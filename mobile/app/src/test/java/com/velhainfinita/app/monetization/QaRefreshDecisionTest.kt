package com.velhainfinita.app.monetization

import android.app.Activity
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Play lento: compras, acknowledge e preço levam 10 s cada (máximo do CONNECT_TIMEOUT_MS do PlayBillingPort). */
private class QaTenSecondPlay(private val purchases: List<PurchaseSnapshot>?) : BillingPort {
    var acknowledged = 0
    override fun setPurchasesListener(listener: () -> Unit) = Unit
    override suspend fun queryPurchases(): List<PurchaseSnapshot>? { delay(10_000); return purchases }
    override suspend fun acknowledge(token: String): Boolean { delay(10_000); acknowledged++; return true }
    override suspend fun queryPrice(productId: String): String? { delay(10_000); return "R$ 1,99" }
    override suspend fun launchPurchase(activity: Activity, productId: String) = PurchaseOutcome.STARTED
}

private class QaEmptyCache : EntitlementCache {
    var written: Entitlement? = null
    override suspend fun read(): Entitlement? = null
    override suspend fun write(value: Entitlement?) { written = value }
}

/** QA rodada 2, ciclo 2 (tarefa 4): a decisão de anúncios com cache vazio sai em ≤ 10 s em todos os ramos. */
@OptIn(ExperimentalCoroutinesApi::class)
class QaRefreshDecisionTest {
    @Test fun `quem comprou vira OWNED em até 10 s sem esperar acknowledge nem preço`() = runTest {
        val play = QaTenSecondPlay(listOf(PurchaseSnapshot("tok", listOf(REMOVE_ADS), PurchaseStatus.PURCHASED, acknowledged = false)))
        val cache = QaEmptyCache()
        val g = PlayEntitlementGateway(play, cache, backgroundScope)
        backgroundScope.launch { g.refresh() }

        advanceTimeBy(9_999)
        assertNull("decidiu antes do Play responder", g.state.value)
        advanceTimeBy(2) // t = 10.001 ms
        assertEquals(Entitlement.OWNED, g.state.value)
        assertEquals(Entitlement.OWNED, cache.written)

        advanceTimeBy(20_000) // acknowledge e preço continuam depois
        assertEquals(1, play.acknowledged)
        assertEquals("R$ 1,99", g.price.value)
    }

    @Test fun `Billing indisponível com cache vazio decide NONE em até 10 s sem esperar o preço`() = runTest {
        val g = PlayEntitlementGateway(QaTenSecondPlay(purchases = null), QaEmptyCache(), backgroundScope)
        backgroundScope.launch { g.refresh() }
        advanceTimeBy(10_001)
        assertEquals(Entitlement.NONE, g.state.value)
    }

    @Test fun `Pix pendente com cache vazio decide PENDING em até 10 s (anúncios continuam)`() = runTest {
        val play = QaTenSecondPlay(listOf(PurchaseSnapshot("tok", listOf(REMOVE_ADS), PurchaseStatus.PENDING, acknowledged = false)))
        val g = PlayEntitlementGateway(play, QaEmptyCache(), backgroundScope)
        backgroundScope.launch { g.refresh() }
        advanceTimeBy(10_001)
        assertEquals(Entitlement.PENDING, g.state.value)
        advanceTimeBy(20_000)
        assertEquals("pendente não é confirmado", 0, play.acknowledged)
    }
}
