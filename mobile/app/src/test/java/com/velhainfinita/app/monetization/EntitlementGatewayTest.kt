package com.velhainfinita.app.monetization

import android.app.Activity
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Play falso: o teste decide o que a consulta devolve; acknowledge marca a compra como confirmada. */
private class FakeBillingPort : BillingPort {
    var purchases: List<PurchaseSnapshot>? = emptyList()
    var price: String? = "R$ 1,99"
    val acknowledged = mutableListOf<String>()
    var launches = 0
    private var listener: (() -> Unit)? = null

    override fun setPurchasesListener(listener: () -> Unit) { this.listener = listener }
    override suspend fun queryPurchases(): List<PurchaseSnapshot>? = purchases
    override suspend fun acknowledge(token: String): Boolean {
        acknowledged += token
        purchases = purchases?.map { if (it.token == token) it.copy(acknowledged = true) else it }
        return true
    }
    override suspend fun queryPrice(productId: String): String? = price
    override suspend fun launchPurchase(activity: Activity, productId: String): PurchaseOutcome {
        launches++
        return PurchaseOutcome.STARTED
    }

    fun purchasesUpdated() = listener!!.invoke()
}

private class MemoryCache(var value: Entitlement? = null) : EntitlementCache {
    override suspend fun read(): Entitlement? = value
    override suspend fun write(value: Entitlement?) { this.value = value }
}

private fun purchase(status: PurchaseStatus, acknowledged: Boolean = false, product: String = REMOVE_ADS) =
    PurchaseSnapshot(token = "t-$status", productIds = listOf(product), status = status, acknowledged = acknowledged)

@OptIn(ExperimentalCoroutinesApi::class)
class EntitlementGatewayTest {
    private val port = FakeBillingPort()

    private fun TestScope.gateway(cache: MemoryCache = MemoryCache()) = PlayEntitlementGateway(port, cache, backgroundScope)

    @Test fun `estado é desconhecido até ler o cache e vira NONE sem compra`() = runTest(UnconfinedTestDispatcher()) {
        val g = gateway()
        assertNull(g.state.value) // cache vazio: desconhecido até o Play responder
        g.refresh()
        assertEquals(Entitlement.NONE, g.state.value)
        assertEquals("R$ 1,99", g.price.value)
    }

    @Test fun `NONE, PENDING e depois OWNED com acknowledge uma única vez`() = runTest(UnconfinedTestDispatcher()) {
        val cache = MemoryCache()
        val g = gateway(cache)
        g.refresh()
        port.purchases = listOf(purchase(PurchaseStatus.PENDING))
        port.purchasesUpdated()
        assertEquals(Entitlement.PENDING, g.state.value)
        assertEquals(emptyList<String>(), port.acknowledged) // nunca confirma PENDING

        port.purchases = listOf(purchase(PurchaseStatus.PURCHASED))
        port.purchasesUpdated()
        assertEquals(Entitlement.OWNED, g.state.value)
        assertEquals(Entitlement.OWNED, cache.value)
        g.refresh()
        g.refresh()
        assertEquals(listOf("t-PURCHASED"), port.acknowledged)
    }

    @Test fun `PENDING cancelado volta a NONE`() = runTest(UnconfinedTestDispatcher()) {
        val g = gateway()
        port.purchases = listOf(purchase(PurchaseStatus.PENDING))
        g.refresh()
        assertEquals(Entitlement.PENDING, g.state.value)
        port.purchases = emptyList()
        g.refresh()
        assertEquals(Entitlement.NONE, g.state.value)
    }

    @Test fun `OWNED revogado ou reembolsado traz os anúncios de volta`() = runTest(UnconfinedTestDispatcher()) {
        val cache = MemoryCache(Entitlement.OWNED)
        val g = gateway(cache)
        port.purchases = emptyList()
        g.refresh()
        assertEquals(Entitlement.NONE, g.state.value)
        assertEquals(Entitlement.NONE, cache.value)
    }

    @Test fun `offline com cache OWNED continua OWNED`() = runTest(UnconfinedTestDispatcher()) {
        val g = gateway(MemoryCache(Entitlement.OWNED))
        assertEquals(Entitlement.OWNED, g.state.value)
        port.purchases = null // Billing indisponível
        g.refresh()
        assertEquals(Entitlement.OWNED, g.state.value)
    }

    @Test fun `outros produtos não dão o direito`() = runTest(UnconfinedTestDispatcher()) {
        val g = gateway()
        port.purchases = listOf(purchase(PurchaseStatus.PURCHASED, product = "outro"))
        g.refresh()
        assertEquals(Entitlement.NONE, g.state.value)
        assertEquals(emptyList<String>(), port.acknowledged)
    }

    @Test fun `compra já confirmada não é confirmada de novo`() = runTest(UnconfinedTestDispatcher()) {
        val g = gateway()
        port.purchases = listOf(purchase(PurchaseStatus.PURCHASED, acknowledged = true))
        g.refresh()
        assertEquals(Entitlement.OWNED, g.state.value)
        assertEquals(emptyList<String>(), port.acknowledged)
    }

    @Test fun `produto indisponível não abre o fluxo de compra`() = runTest(UnconfinedTestDispatcher()) {
        val g = gateway()
        port.price = null
        g.refresh()
        assertNull(g.price.value)
        assertEquals(PurchaseOutcome.UNAVAILABLE, g.launchPurchase(Activity()))
        assertEquals(0, port.launches)
        port.price = "R$ 1,99"
        assertEquals(PurchaseOutcome.STARTED, g.launchPurchase(Activity()))
    }

    @Test fun `limpar o cache na exclusão de dados consulta o Play de novo`() = runTest(UnconfinedTestDispatcher()) {
        val cache = MemoryCache(Entitlement.OWNED)
        val g = gateway(cache)
        port.purchases = listOf(purchase(PurchaseStatus.PURCHASED, acknowledged = true))
        g.clearCache()
        assertEquals(Entitlement.OWNED, g.state.value) // a compra fica na conta Google
        assertEquals(Entitlement.OWNED, cache.value)
    }
}
