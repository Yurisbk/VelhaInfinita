package com.velhainfinita.app.monetization

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** N1 do QA: um pedido por entrada de tela; recarga só depois de uma falha, uma vez por falha. */
class BannerReloadGateTest {
    private val gate = BannerReloadGate()

    @Test fun `com a primeira carga em andamento, ON_RESUME e rede disponível não pedem de novo`() {
        // ao entrar na tela: ON_RESUME imediato + onAvailable no registro do callback
        assertFalse(gate.tryReload())
        assertFalse(gate.tryReload())
    }

    @Test fun `depois de uma falha recarrega uma única vez`() {
        gate.onFailed()
        assertTrue(gate.tryReload()) // rede voltou
        assertFalse(gate.tryReload()) // ON_RESUME logo depois: a recarga já está em andamento
    }

    @Test fun `cada falha libera exatamente uma recarga`() {
        var reloads = 0
        repeat(3) {
            gate.onFailed()
            repeat(4) { if (gate.tryReload()) reloads++ }
        }
        assertEquals(3, reloads)
    }

    @Test fun `depois de carregar nunca recarrega`() {
        gate.onFailed()
        assertTrue(gate.tryReload())
        // a recarga deu certo (onAdLoaded não libera nada)
        assertFalse(gate.tryReload())
    }
}
