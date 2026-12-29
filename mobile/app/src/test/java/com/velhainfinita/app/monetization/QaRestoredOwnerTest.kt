package com.velhainfinita.app.monetization

import android.app.Activity
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * QA (retomada E2, rodada 1): decisão 5 / M8 — "quem comprou não inicializa SDK de anúncios nem UMP".
 *
 * Cenário real: quem comprou troca de aparelho ou reinstala. O backup do Android restaura player.preferences_pb (aviso
 * aceito), mas o cache do direito fica fora do backup de propósito ("o Play é a fonte da verdade num aparelho novo").
 * Na abertura, o cache vazio vira NONE na hora, antes de o Play responder; o MainActivity repassa (NONE, aceito) ao
 * AdsCoordinator, que inicia UMP + Mobile Ads para alguém que já é OWNED.
 */
private class StartCountingAds : AdsGateway {
    override val ready = MutableStateFlow(false)
    override val privacyOptionsRequired: StateFlow<Boolean> = MutableStateFlow(false)
    override val interstitialReady = false
    var starts = 0

    override fun start(activity: Activity) { starts++ }
    override fun showPrivacyOptions(activity: Activity) = Unit
    override fun showInterstitial(activity: Activity) = false

    @Composable override fun Banner(modifier: Modifier) = Unit
}

/** Play que demora a responder (conexão ao Billing + consulta de preço + consulta de compras). */
private class SlowPlay(private val owned: CompletableDeferred<Unit>) : BillingPort {
    override fun setPurchasesListener(listener: () -> Unit) = Unit
    override suspend fun queryPurchases(): List<PurchaseSnapshot> {
        owned.await()
        return listOf(PurchaseSnapshot("t", listOf(REMOVE_ADS), PurchaseStatus.PURCHASED, acknowledged = true))
    }
    override suspend fun acknowledge(token: String) = true
    override suspend fun queryPrice(productId: String): String? = "R$ 1,99"
    override suspend fun launchPurchase(activity: Activity, productId: String) = PurchaseOutcome.STARTED
}

private class EmptyCache : EntitlementCache {
    override suspend fun read(): Entitlement? = null
    override suspend fun write(value: Entitlement?) = Unit
}

@OptIn(ExperimentalCoroutinesApi::class)
class QaRestoredOwnerTest {

    @Test fun `quem comprou e restaurou o backup em aparelho novo nunca inicia UMP nem Mobile Ads`() = runTest(UnconfinedTestDispatcher()) {
        val playAnswered = CompletableDeferred<Unit>()
        val gateway = PlayEntitlementGateway(SlowPlay(playAnswered), EmptyCache(), backgroundScope)
        val ads = StartCountingAds()
        val coordinator = AdsCoordinator(ads, gateway.state, InterstitialPolicy { 0L })
        val consentedFromBackup = MutableStateFlow(true)
        val activity = Activity()

        // Mesma ligação do MainActivity.onCreate: refresh ao abrir + combine(direito, aceite) → onAppReady.
        backgroundScope.launch { gateway.refresh() }
        backgroundScope.launch {
            combine(gateway.state, consentedFromBackup) { e, c -> e to c }
                .distinctUntilChanged()
                .collect { (_, consented) -> coordinator.onAppReady(activity, consented) }
        }

        playAnswered.complete(Unit) // o Play responde: a compra existe
        assertEquals(Entitlement.OWNED, gateway.state.value)
        assertEquals("UMP/Mobile Ads iniciados para quem já é OWNED", 0, ads.starts)
    }

    // QA (rodada final): a espera pelo Play não pode deixar quem não comprou (ou tem Pix pendente) sem anúncio para sempre.
    private fun TestScope.reinstall(port: BillingPort): Pair<PlayEntitlementGateway, StartCountingAds> {
        val gateway = PlayEntitlementGateway(port, EmptyCache(), backgroundScope)
        val ads = StartCountingAds()
        val coordinator = AdsCoordinator(ads, gateway.state, InterstitialPolicy { 0L })
        backgroundScope.launch {
            combine(gateway.state, MutableStateFlow(true)) { e, c -> e to c }
                .distinctUntilChanged()
                .collect { (_, consented) -> coordinator.onAppReady(Activity(), consented) }
        }
        return gateway to ads
    }

    private class AnsweringPlay(private val answer: CompletableDeferred<List<PurchaseSnapshot>?>) : BillingPort {
        override fun setPurchasesListener(listener: () -> Unit) = Unit
        override suspend fun queryPurchases() = answer.await()
        override suspend fun acknowledge(token: String) = true
        override suspend fun queryPrice(productId: String): String? = null
        override suspend fun launchPurchase(activity: Activity, productId: String) = PurchaseOutcome.ERROR
    }

    @Test fun `reinstalado sem compra espera o Play e então inicia os anúncios uma vez`() = runTest(UnconfinedTestDispatcher()) {
        val answer = CompletableDeferred<List<PurchaseSnapshot>?>()
        val (gateway, ads) = reinstall(AnsweringPlay(answer))
        backgroundScope.launch { gateway.refresh() }
        assertNull(gateway.state.value)
        assertEquals("nada inicia antes de o Play responder", 0, ads.starts)
        answer.complete(emptyList())
        assertEquals(Entitlement.NONE, gateway.state.value)
        assertEquals(1, ads.starts)
    }

    @Test fun `reinstalado com Pix pendente continua com anúncios`() = runTest(UnconfinedTestDispatcher()) {
        val answer = CompletableDeferred<List<PurchaseSnapshot>?>()
        val (gateway, ads) = reinstall(AnsweringPlay(answer))
        backgroundScope.launch { gateway.refresh() }
        answer.complete(listOf(PurchaseSnapshot("t", listOf(REMOVE_ADS), PurchaseStatus.PENDING, acknowledged = false)))
        assertEquals(Entitlement.PENDING, gateway.state.value)
        assertEquals(1, ads.starts)
    }

    @Test fun `reinstalado sem Play disponível segue como NONE e inicia os anúncios`() = runTest(UnconfinedTestDispatcher()) {
        val answer = CompletableDeferred<List<PurchaseSnapshot>?>()
        val (gateway, ads) = reinstall(AnsweringPlay(answer))
        backgroundScope.launch { gateway.refresh() }
        answer.complete(null) // Billing indisponível ou erro
        assertEquals(Entitlement.NONE, gateway.state.value)
        assertEquals(1, ads.starts)
    }
}
