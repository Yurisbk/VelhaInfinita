package com.velhainfinita.app.game

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** M15/P6: a tabela de abertura do "insane" é idêntica ao que a busca calcula do zero nas 10 entradas. */
class OpeningBookTest {

    @Test fun `tem exatamente as 10 entradas da abertura`() {
        assertEquals(10, OPENING_BOOK.size)
    }

    @Test fun `cada entrada é igual ao bestMove calculado do zero`() {
        for ((state, move) in OPENING_BOOK) {
            assertEquals("estado ${state.board}", insaneSearch(state), move)
            assertEquals(move, chooseMove(state, Difficulty.INSANE))
        }
    }

    @Test fun `a chave é o estado completo, não só o tabuleiro`() {
        val afterCenter = applyMove(createInitialState(), 4)
        // mesmo tabuleiro e filas, mas com a vez trocada: não é a posição da tabela
        assertNull(OPENING_BOOK[afterCenter.copy(currentPlayer = Player.X)])
        assertNull(OPENING_BOOK[createInitialState().copy(currentPlayer = Player.O)])
    }

    @Test fun `fora da abertura segue a busca normal`() {
        val mid = listOf(0, 3, 1, 4, 8).fold(createInitialState(), ::applyMove)
        assertNull(OPENING_BOOK[mid])
        assertEquals(insaneSearch(mid), chooseMove(mid, Difficulty.INSANE))
    }
}
