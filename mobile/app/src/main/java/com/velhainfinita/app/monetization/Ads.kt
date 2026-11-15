package com.velhainfinita.app.monetization

import android.app.Activity
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine

/** Fronteira com AdMob + UMP (AdMobAdsGateway no app, falso nos testes). */
interface AdsGateway {
    /** true só depois de o UMP permitir (canRequestAds) e o SDK inicializar. */
    val ready: StateFlow<Boolean>

    /** UMP exige a entrada "Opções de privacidade de anúncios" (UE/Reino Unido/Suíça). */
    val privacyOptionsRequired: StateFlow<Boolean>

    val interstitialReady: Boolean

    /** Banner atual já carregado: o rodapé (banner + link) só aparece com ele (bug 3 do QA). */
    val bannerLoaded: StateFlow<Boolean> get() = ready

    /** UMP → formulário só se a lei exigir → inicializa e pré-carrega só se canRequestAds. Idempotente. */
    fun start(activity: Activity)

    fun showPrivacyOptions(activity: Activity)

    /** false = não havia intersticial carregado: o jogo segue sem esperar e o gateway pede outra carga. */
    fun showInterstitial(activity: Activity): Boolean

    @Composable
    fun Banner(modifier: Modifier)
}

/**
 * Um intersticial por vez: carrega no máximo um, e quem tenta mostrar sem anúncio pronto dispara outra carga
 * (depois de abrir offline ou de um no-fill, a sessão não fica sem intersticial). Chamado só na main thread.
 */
class InterstitialSlot<T : Any>(private val load: (done: (T?) -> Unit) -> Unit) {
    private var ad: T? = null
    private var loading = false

    val ready: Boolean get() = ad != null

    fun ensureLoaded() {
        if (ad != null || loading) return
        loading = true
        load { result ->
            loading = false
            ad = result
        }
    }

    /** Entrega o anúncio carregado (uma vez só) ou null, e nesse caso pede outra carga. */
    fun take(): T? {
        val current = ad ?: return null.also { ensureLoaded() }
        ad = null
        return current
    }
}

/**
 * Banner recarrega só depois de uma falha, uma vez por falha (N1 do QA): enquanto a carga está em andamento ou depois
 * de um sucesso, ON_RESUME e "rede disponível" não pedem outro anúncio. Chamado só na main thread.
 */
class BannerReloadGate {
    private var failed = false

    fun onFailed() {
        failed = true
    }

    /** true = pode recarregar agora; a recarga passa a contar como em andamento. */
    fun tryReload(): Boolean = failed.also { failed = false }
}

private const val GAMES_PER_INTERSTITIAL = 3
private const val MIN_INTERVAL_MS = 3 * 60_000L

/** Decisão 3: no máximo 1 intersticial a cada 3 partidas terminadas e com ≥ 3 min entre eles; nunca online. */
// shortcut: contagem e último horário só em memória (zeram ao reabrir o app, então os 3 min não valem entre sessões); persistir no DataStore se isso incomodar.
class InterstitialPolicy(private val now: () -> Long) {
    private var finishedGames = 0
    private var lastShownAt: Long? = null

    fun onGameFinished() {
        finishedGames++
    }

    fun shouldShow(online: Boolean): Boolean =
        !online && finishedGames >= GAMES_PER_INTERSTITIAL && lastShownAt.let { it == null || now() - it >= MIN_INTERVAL_MS }

    fun markShown() {
        finishedGames = 0
        lastShownAt = now()
    }
}

/** Regras de produto dos anúncios, sem SDK: testáveis na JVM. */
class AdsCoordinator(
    private val ads: AdsGateway,
    private val entitlement: StateFlow<Entitlement?>,
    private val policy: InterstitialPolicy,
) {
    /** Banner e link "Remover anúncios" só com SDK pronto e sem a compra. */
    val showAds: Flow<Boolean> = combine(entitlement, ads.ready) { e, ready -> ready && e != null && e != Entitlement.OWNED }

    val privacyOptionsRequired: StateFlow<Boolean> get() = ads.privacyOptionsRequired

    /**
     * Só depois do aviso LGPD aceito e do direito conhecido. Quem comprou nunca inicializa Mobile Ads nem UMP
     * (decisão 5): nenhum dado vai para o AdMob.
     */
    fun onAppReady(activity: Activity, consented: Boolean) {
        val e = entitlement.value
        if (!consented || e == null || e == Entitlement.OWNED) return
        ads.start(activity)
    }

    fun onGameFinished() = policy.onGameFinished()

    /** Transição "Jogar de novo"/"Voltar" depois do resultado de Local/CPU. true = mostrou. */
    fun onResultTransition(activity: Activity, online: Boolean): Boolean {
        if (entitlement.value == Entitlement.OWNED || !ads.ready.value) return false
        if (!policy.shouldShow(online)) return false
        // Mesmo sem anúncio pronto, a chamada chega ao gateway: é ela que dispara a nova carga (bug 1 do QA).
        if (!ads.showInterstitial(activity)) return false
        policy.markShown()
        return true
    }
}
