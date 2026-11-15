package com.velhainfinita.app.monetization

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Bug 1 do QA: depois de uma falha (offline, sem anúncio), a próxima tentativa de mostrar pede outra carga. */
class InterstitialSlotTest {
    private val pending = mutableListOf<(String?) -> Unit>()
    private val slot = InterstitialSlot<String> { done -> pending += done }

    @Test fun `carga que falha deixa vazio e a próxima tentativa de mostrar pede outra`() {
        slot.ensureLoaded()
        pending.removeAt(0)(null) // offline / sem anúncio
        assertFalse(slot.ready)
        assertNull(slot.take()) // o jogo segue sem anúncio...
        assertEquals(1, pending.size) // ...e uma nova carga foi pedida
        pending.removeAt(0)("anúncio")
        assertEquals("anúncio", slot.take())
    }

    @Test fun `nunca pede duas cargas ao mesmo tempo`() {
        slot.ensureLoaded()
        slot.ensureLoaded()
        assertNull(slot.take())
        assertNull(slot.take())
        assertEquals(1, pending.size)
    }

    @Test fun `com anúncio carregado não pede outro e entrega uma vez só`() {
        slot.ensureLoaded()
        pending.removeAt(0)("a")
        slot.ensureLoaded()
        assertTrue(pending.isEmpty())
        assertTrue(slot.ready)
        assertEquals("a", slot.take())
        assertFalse(slot.ready)
    }

    @Test fun `sem nenhuma carga anterior, mostrar dispara a primeira`() {
        assertNull(slot.take())
        assertEquals(1, pending.size)
    }
}
