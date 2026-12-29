package com.velhainfinita.app.monetization

import android.app.Activity
import com.velhainfinita.app.AppLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Produto único "Remover anúncios" (ID permanente no Play Console). */
const val REMOVE_ADS = "remove_ads"

enum class Entitlement { NONE, PENDING, OWNED }

enum class PurchaseOutcome { STARTED, UNAVAILABLE, ERROR }

/** Direito "Remover anúncios". A compra fica na conta Google; nunca é ligada ao playerId. */
interface EntitlementGateway {
    /** null até o cache ser lido: nenhuma decisão sobre anúncios é tomada antes disso. */
    val state: StateFlow<Entitlement?>

    /** Preço localizado vindo do Play; null = Billing ou produto indisponível. */
    val price: StateFlow<String?>

    /** Consulta o Play (ao abrir e ao voltar ao app). Offline mantém o cache. */
    suspend fun refresh()

    suspend fun launchPurchase(activity: Activity): PurchaseOutcome

    /** "Excluir meus dados": esquece o cache e consulta o Play de novo. */
    suspend fun clearCache()
}

enum class PurchaseStatus { PURCHASED, PENDING, OTHER }

data class PurchaseSnapshot(val token: String, val productIds: List<String>, val status: PurchaseStatus, val acknowledged: Boolean)

/** Fronteira com o Play Billing (PlayBillingPort no app, falso nos testes). Nunca lança exceção. */
interface BillingPort {
    fun setPurchasesListener(listener: () -> Unit)

    /** null = Billing indisponível ou erro: quem chama mantém o que sabia. */
    suspend fun queryPurchases(): List<PurchaseSnapshot>?

    suspend fun acknowledge(token: String): Boolean

    suspend fun queryPrice(productId: String): String?

    suspend fun launchPurchase(activity: Activity, productId: String): PurchaseOutcome
}

/** Cache local do direito, para jogar offline sem anúncio depois de comprar. O Play é a fonte da verdade. */
interface EntitlementCache {
    suspend fun read(): Entitlement?
    suspend fun write(value: Entitlement?)
}

/** Compra concluída vale mais que pendente; Pix/boleto pendente mantém os anúncios. */
fun entitlementOf(purchases: List<PurchaseSnapshot>): Entitlement {
    val mine = purchases.filter { REMOVE_ADS in it.productIds }
    return when {
        mine.any { it.status == PurchaseStatus.PURCHASED } -> Entitlement.OWNED
        mine.any { it.status == PurchaseStatus.PENDING } -> Entitlement.PENDING
        else -> Entitlement.NONE
    }
}

class PlayEntitlementGateway(
    private val port: BillingPort,
    private val cache: EntitlementCache,
    private val scope: CoroutineScope,
) : EntitlementGateway {
    private val _state = MutableStateFlow<Entitlement?>(null)
    override val state: StateFlow<Entitlement?> = _state.asStateFlow()

    private val _price = MutableStateFlow<String?>(null)
    override val price: StateFlow<String?> = _price.asStateFlow()

    private val mutex = Mutex()

    // A resposta do Play sempre vence o cache, então o cache entra primeiro. Cache vazio (reinstalação/aparelho novo)
    // mantém null até o Play responder: quem já comprou não pode iniciar UMP/Mobile Ads nesse intervalo (decisão 5).
    private val cacheLoaded = scope.async { cache.read()?.let { _state.value = it } }

    init {
        // Também dispara fora do fluxo de compra (Pix/boleto confirmado depois): recalcula tudo.
        port.setPurchasesListener { scope.launch { refresh() } }
    }

    override suspend fun refresh() = mutex.withLock {
        cacheLoaded.await()
        // Compras primeiro: a decisão de anúncios com cache vazio não espera o preço nem o acknowledge (≤ 10 s).
        val purchases = port.queryPurchases()
        if (purchases == null) {
            // Sem cache e sem Play: segue como quem não comprou (não inventa compra).
            if (_state.value == null) _state.value = Entitlement.NONE
            AppLog.d("Billing indisponível: mantém o cache")
        } else {
            val value = entitlementOf(purchases)
            _state.value = value
            cache.write(value)
            // Só PURCHASED é confirmado; o Play reembolsa o que não for confirmado em 3 dias. Falha tenta de novo no próximo refresh.
            purchases.filter { it.status == PurchaseStatus.PURCHASED && !it.acknowledged && REMOVE_ADS in it.productIds }
                .forEach { if (!port.acknowledge(it.token)) AppLog.w("acknowledge falhou") }
        }
        if (_price.value == null) _price.value = port.queryPrice(REMOVE_ADS)
    }

    override suspend fun launchPurchase(activity: Activity): PurchaseOutcome {
        if (_price.value == null) _price.value = port.queryPrice(REMOVE_ADS)
        if (_price.value == null) return PurchaseOutcome.UNAVAILABLE
        return port.launchPurchase(activity, REMOVE_ADS)
    }

    override suspend fun clearCache() {
        cache.write(null)
        refresh()
    }
}
