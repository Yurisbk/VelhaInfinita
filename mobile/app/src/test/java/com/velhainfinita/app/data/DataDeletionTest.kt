package com.velhainfinita.app.data

import android.app.Activity
import com.velhainfinita.app.monetization.BillingPort
import com.velhainfinita.app.monetization.Entitlement
import com.velhainfinita.app.monetization.EntitlementCache
import com.velhainfinita.app.monetization.PlayEntitlementGateway
import com.velhainfinita.app.monetization.PurchaseOutcome
import com.velhainfinita.app.monetization.PurchaseSnapshot
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

/** Bug 2 do QA: a exclusão continua mesmo que a tela do Perfil feche durante o "Excluindo…". */
@OptIn(ExperimentalCoroutinesApi::class)
class DataDeletionTest {
    private val response = CompletableDeferred<Boolean>()
    private var sentFor: String? = null
    private var localCleared = false

    private fun kotlinx.coroutines.test.TestScope.deletion() = DataDeletion(
        deleteRemote = { id -> sentFor = id; response.await() },
        playerId = { "123e4567-e89b-42d3-a456-426614174000" },
        clearLocal = { localCleared = true },
        scope = backgroundScope, // escopo de app
    )

    @Test fun `204 depois de a tela fechar ainda apaga os dados locais`() = runTest(UnconfinedTestDispatcher()) {
        val d = deletion()
        val screen = CoroutineScope(coroutineContext + Job())
        screen.launch { d.start() }
        assertEquals("123e4567-e89b-42d3-a456-426614174000", sentFor)
        assertEquals(DeleteState.DELETING, d.state.value)
        screen.cancel() // usuário saiu do Perfil
        response.complete(true) // 204
        assertTrue(localCleared)
        assertEquals(DeleteState.IDLE, d.state.value)
    }

    @Test fun `404 ou qualquer outra resposta mantém os dados e mostra erro`() = runTest(UnconfinedTestDispatcher()) {
        val d = deletion()
        d.start()
        response.complete(false)
        assertFalse(localCleared)
        assertEquals(DeleteState.FAILED, d.state.value)
    }

    // N2 do QA: o erro não fica preso na tela ao sair e voltar ao Perfil.
    @Test fun `erro some ao abrir ou sair do Perfil`() = runTest(UnconfinedTestDispatcher()) {
        val d = deletion()
        d.start()
        response.complete(false)
        assertEquals(DeleteState.FAILED, d.state.value)
        d.dismissError()
        assertEquals(DeleteState.IDLE, d.state.value)
    }

    @Test fun `sair do Perfil durante a exclusão não interrompe o 204`() = runTest(UnconfinedTestDispatcher()) {
        val d = deletion()
        d.start()
        d.dismissError() // ViewModel do Perfil destruído durante o "Excluindo…"
        assertEquals(DeleteState.DELETING, d.state.value)
        response.complete(true)
        assertTrue(localCleared)
        assertEquals(DeleteState.IDLE, d.state.value)
    }

    // Bug 2 do QA (rodada 1 da retomada): disco cheio na limpeza local depois do 204 não pode derrubar o app.
    @Test fun `falha de disco na limpeza local depois do 204 vira erro sem crash`() = runTest(UnconfinedTestDispatcher()) {
        val d = DataDeletion({ true }, { "id-00000001" }, { throw IOException("disco cheio") }, backgroundScope)
        d.start()
        assertEquals(DeleteState.FAILED, d.state.value) // repetir é seguro: o DELETE é idempotente
    }

    @Test fun `falha de disco ao ler o playerId vira erro sem crash e não chama o servidor`() = runTest(UnconfinedTestDispatcher()) {
        var calls = 0
        val d = DataDeletion({ calls++; true }, { throw IOException("disco") }, {}, backgroundScope)
        d.start()
        assertEquals(DeleteState.FAILED, d.state.value)
        assertEquals(0, calls)
    }

    // Bug baixo da Entrega 2: depois do 204, a limpeza local esperava o Play (7,2 s); se o processo morresse, o id antigo ficava.
    @Test fun `204 limpa os dados locais na hora mesmo com o Play travado`() = runTest(UnconfinedTestDispatcher()) {
        val playStuck = CompletableDeferred<Unit>()
        var purchaseQueries = 0
        val stuckPlay = object : BillingPort {
            override fun setPurchasesListener(listener: () -> Unit) = Unit
            override suspend fun queryPurchases(): List<PurchaseSnapshot> { purchaseQueries++; playStuck.await(); return emptyList() }
            override suspend fun acknowledge(token: String) = true
            override suspend fun queryPrice(productId: String): String? { playStuck.await(); return null }
            override suspend fun launchPurchase(activity: Activity, productId: String) = PurchaseOutcome.ERROR
        }
        val cache = object : EntitlementCache {
            var value: Entitlement? = Entitlement.NONE
            override suspend fun read() = value
            override suspend fun write(value: Entitlement?) { this.value = value }
        }
        val entitlement = PlayEntitlementGateway(stuckPlay, cache, backgroundScope)
        val d = DataDeletion({ true }, { "id-00000001" }, { localCleared = true }, backgroundScope, afterClear = entitlement::clearCache)

        d.start()

        assertTrue("dados locais esperaram o Play", localCleared)
        assertEquals(DeleteState.IDLE, d.state.value)
        assertEquals("a consulta ao Play ainda roda depois", 1, purchaseQueries)
        playStuck.complete(Unit)
    }

    @Test fun `toque duplo não envia duas exclusões`() = runTest(UnconfinedTestDispatcher()) {
        var calls = 0
        val d = DataDeletion({ calls++; response.await() }, { "id-00000001" }, {}, backgroundScope)
        d.start()
        d.start()
        assertEquals(1, calls)
    }
}
