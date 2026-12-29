package com.velhainfinita.app.monetization

import android.app.Activity
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * QA da Entrega 2: casos de M8 a M10 que os testes do dev não cobriam
 * (transições no meio da sessão, UMP recusado, acknowledge que falha).
 */
private class QaAds : AdsGateway {
    override val ready = MutableStateFlow(false)
    override val privacyOptionsRequired: StateFlow<Boolean> = MutableStateFlow(false)
    override var interstitialReady = true
    var starts = 0
    var shown = 0

    override fun start(activity: Activity) { starts++ }
    override fun showPrivacyOptions(activity: Activity) = Unit
    override fun showInterstitial(activity: Activity): Boolean { shown++; return true }

    @Composable override fun Banner(modifier: Modifier) = Unit
}

private class QaBillingPort : BillingPort {
    var purchases: List<PurchaseSnapshot>? = emptyList()
    var ackResult = true
    val ackCalls = mutableListOf<String>()
    private var listener: (() -> Unit)? = null

    override fun setPurchasesListener(listener: () -> Unit) { this.listener = listener }
    override suspend fun queryPurchases(): List<PurchaseSnapshot>? = purchases
    override suspend fun acknowledge(token: String): Boolean {
        ackCalls += token
        if (ackResult) purchases = purchases?.map { if (it.token == token) it.copy(acknowledged = true) else it }
        return ackResult
    }
    override suspend fun queryPrice(productId: String): String? = "R$ 1,99"
    override suspend fun launchPurchase(activity: Activity, productId: String) = PurchaseOutcome.STARTED

    fun purchasesUpdated() = listener!!.invoke()
}

private class QaCache(var value: Entitlement? = null) : EntitlementCache {
    override suspend fun read(): Entitlement? = value
    override suspend fun write(value: Entitlement?) { this.value = value }
}

class QaAdsCoordinatorTest {
    private var clock = 0L
    private val ads = QaAds()
    private val entitlement = MutableStateFlow<Entitlement?>(Entitlement.NONE)
    private val coordinator = AdsCoordinator(ads, entitlement, InterstitialPolicy { clock })
    private val activity = Activity()

    @Test fun `aberto com OWNED e revogado na sessão inicializa os anúncios e o banner volta`() = runTest {
        entitlement.value = Entitlement.OWNED
        coordinator.onAppReady(activity, consented = true)
        assertEquals(0, ads.starts)

        entitlement.value = Entitlement.NONE // reembolso/revogação detectado no refresh
        coordinator.onAppReady(activity, consented = true)
        assertEquals(1, ads.starts)
        ads.ready.value = true
        assertTrue(coordinator.showAds.first())
    }

    @Test fun `PENDING que vira OWNED no meio da sessão corta o intersticial já devido`() {
        ads.ready.value = true
        entitlement.value = Entitlement.PENDING
        repeat(3) { coordinator.onGameFinished() }
        entitlement.value = Entitlement.OWNED
        assertFalse(coordinator.onResultTransition(activity, online = false))
        assertEquals(0, ads.shown)
    }

    @Test fun `UMP recusado ou SDK não inicializado nunca mostra intersticial nem banner`() = runTest {
        // ready continua false quando canRequestAds() é false
        repeat(6) { coordinator.onGameFinished() }
        clock += 10 * 60_000
        assertFalse(coordinator.onResultTransition(activity, online = false))
        assertEquals(0, ads.shown)
        assertFalse(coordinator.showAds.first())
    }

    @Test fun `exatamente 3 minutos depois do último já permite o próximo`() {
        ads.ready.value = true
        repeat(3) { coordinator.onGameFinished() }
        assertTrue(coordinator.onResultTransition(activity, online = false))
        repeat(3) { coordinator.onGameFinished() }
        clock += 3 * 60_000 - 1
        assertFalse(coordinator.onResultTransition(activity, online = false))
        clock += 1
        assertTrue(coordinator.onResultTransition(activity, online = false))
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class QaEntitlementGatewayTest {
    private val port = QaBillingPort()
    private fun purchase(status: PurchaseStatus, token: String, acknowledged: Boolean = false) =
        PurchaseSnapshot(token, listOf(REMOVE_ADS), status, acknowledged)

    @Test fun `acknowledge que falha é tentado de novo no próximo refresh e depois para`() = runTest(UnconfinedTestDispatcher()) {
        val g = PlayEntitlementGateway(port, QaCache(), backgroundScope)
        port.purchases = listOf(purchase(PurchaseStatus.PURCHASED, "t1"))
        port.ackResult = false
        g.refresh()
        assertEquals(Entitlement.OWNED, g.state.value)
        port.ackResult = true
        g.refresh()
        g.refresh()
        assertEquals(listOf("t1", "t1"), port.ackCalls)
    }

    @Test fun `PENDING e PURCHASED juntos valem OWNED e só o PURCHASED é confirmado`() = runTest(UnconfinedTestDispatcher()) {
        val g = PlayEntitlementGateway(port, QaCache(), backgroundScope)
        port.purchases = listOf(purchase(PurchaseStatus.PENDING, "p"), purchase(PurchaseStatus.PURCHASED, "b"))
        g.refresh()
        assertEquals(Entitlement.OWNED, g.state.value)
        assertEquals(listOf("b"), port.ackCalls)
    }

    @Test fun `reembolso avisado pelo listener derruba OWNED para NONE e grava no cache`() = runTest(UnconfinedTestDispatcher()) {
        val cache = QaCache()
        val g = PlayEntitlementGateway(port, cache, backgroundScope)
        port.purchases = listOf(purchase(PurchaseStatus.PURCHASED, "t", acknowledged = true))
        g.refresh()
        assertEquals(Entitlement.OWNED, g.state.value)
        port.purchases = emptyList()
        port.purchasesUpdated()
        assertEquals(Entitlement.NONE, g.state.value)
        assertEquals(Entitlement.NONE, cache.value)
    }

    @Test fun `offline sem cache fica NONE e não inventa compra`() = runTest(UnconfinedTestDispatcher()) {
        val g = PlayEntitlementGateway(port, QaCache(), backgroundScope)
        port.purchases = null
        g.refresh()
        assertEquals(Entitlement.NONE, g.state.value)
    }
}
