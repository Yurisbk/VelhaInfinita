package com.velhainfinita.app.monetization

import android.app.Activity
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

/** Play lento: cada consulta leva o máximo do CONNECT_TIMEOUT_MS do PlayBillingPort (10 s). */
private class TenSecondPlay : BillingPort {
    override fun setPurchasesListener(listener: () -> Unit) = Unit
    override suspend fun queryPurchases(): List<PurchaseSnapshot> { delay(10_000); return emptyList() }
    override suspend fun acknowledge(token: String) = true
    override suspend fun queryPrice(productId: String): String? { delay(10_000); return "R$ 1,99" }
    override suspend fun launchPurchase(activity: Activity, productId: String) = PurchaseOutcome.STARTED
}

private class NoCache : EntitlementCache {
    override suspend fun read(): Entitlement? = null
    override suspend fun write(value: Entitlement?) = Unit
}

/** Bug baixo da Entrega 2: com cache vazio a decisão de anúncios esperava preço + compras (~20 s). */
@OptIn(ExperimentalCoroutinesApi::class)
class RefreshTimingTest {
    @Test fun `cache vazio e Play lento decide NONE em até 10 s, sem esperar o preço`() = runTest {
        val g = PlayEntitlementGateway(TenSecondPlay(), NoCache(), backgroundScope)
        backgroundScope.launch { g.refresh() }
        advanceTimeBy(10_001)
        assertEquals(Entitlement.NONE, g.state.value)
        advanceTimeBy(10_000) // advanceUntilIdle não roda o backgroundScope
        // O preço continua sendo buscado (tela de compra).
        assertEquals("R$ 1,99", g.price.value)
    }
}
