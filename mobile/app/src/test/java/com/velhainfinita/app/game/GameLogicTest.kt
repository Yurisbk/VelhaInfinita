package com.velhainfinita.app.game

import com.velhainfinita.app.game.Player.O
import com.velhainfinita.app.game.Player.X
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** Espelho 1:1 de client/src/__tests__/gameLogic.test.ts (12 casos) + regra da peça que some. */
class GameLogicTest {

    private fun play(vararg moves: Int): GameState = moves.fold(createInitialState(), ::applyMove)

    // createInitialState
    @Test fun `cria tabuleiro 3x3 vazio`() {
        val s = createInitialState()
        assertEquals(9, s.board.size)
        assertTrue(s.board.all { it == null })
        assertEquals(X, s.currentPlayer)
        assertNull(s.winner)
        assertNull(s.fadingCell)
        assertEquals(0, s.queues.getValue(X).size)
        assertEquals(0, s.queues.getValue(O).size)
    }

    // checkWinner
    @Test fun `linha horizontal 0,1,2`() {
        val board = listOf(X, X, X, null, null, null, null, null, null)
        assertTrue(checkWinner(board, X))
        assertFalse(checkWinner(board, O))
    }

    @Test fun `coluna vertical 0,3,6`() {
        val board = listOf(O, null, null, O, null, null, O, null, null)
        assertTrue(checkWinner(board, O))
    }

    @Test fun `diagonal 2,4,6`() {
        val board = listOf(null, null, X, null, X, null, X, null, null)
        assertTrue(checkWinner(board, X))
    }

    // applyMove – movimentos básicos
    @Test fun `coloca peça e troca jogador`() {
        val s1 = applyMove(createInitialState(), 4)
        assertEquals(X, s1.board[4])
        assertEquals(O, s1.currentPlayer)
        assertEquals(listOf(4), s1.queues.getValue(X))
    }

    @Test fun `ignora célula ocupada`() {
        val s = applyMove(createInitialState(), 0)
        assertSame(s, applyMove(s, 0))
    }

    @Test fun `detecta vitória em 5 jogadas alternadas`() {
        val s = play(0, 3, 1, 4, 2)
        assertEquals(X, s.winner)
        assertTrue(isGameOver(s))
    }

    // regra infinita
    @Test fun `remove a peça mais antiga na 4ª jogada do mesmo jogador`() {
        var s = play(0, 1, 2, 3, 6) // X: 0,2,6 (3 peças)
        assertNull(s.fadingCell) // vez de O, O tem 2 peças
        s = applyMove(s, 4) // O (3 peças)
        assertEquals(0, s.fadingCell) // vez de X, X tem 3 → a 0 vai sumir
        s = applyMove(s, 8) // X 4ª peça → remove 0
        assertNull(s.board[0])
        assertEquals(listOf(2, 6, 8), s.queues.getValue(X))
    }

    @Test fun `não remove antes de ter 4 peças`() {
        val s = play(0, 1, 2)
        assertEquals(2, s.queues.getValue(X).size)
        assertEquals(X, s.board[0])
    }

    // getValidMoves
    @Test fun `retorna 9 movimentos no início`() {
        assertEquals(9, getValidMoves(createInitialState()).size)
    }

    @Test fun `exclui células ocupadas`() {
        val s = applyMove(createInitialState(), 5)
        assertFalse(getValidMoves(s).contains(5))
        assertEquals(8, getValidMoves(s).size)
    }

    // getWinningLine
    @Test fun `retorna a linha completada pelo vencedor`() {
        val s = play(0, 3, 1, 4, 2)
        assertEquals(X, s.winner)
        assertEquals(listOf(0, 1, 2), getWinningLine(s.board, X))
        assertEquals(emptyList<Int>(), getWinningLine(s.board, O))
    }

    // Caso extra do plano: a peça removida na 4ª jogada não conta para a vitória.
    @Test fun `peça que some não compõe vitória`() {
        val s = play(0, 3, 1, 4, 8, 6, 2) // X: 0,1,8 → joga 2; 0 sai antes de checar 0-1-2
        assertNull(s.winner)
        assertNull(s.board[0])
        assertEquals(listOf(1, 8, 2), s.queues.getValue(X))
        assertEquals(O, s.currentPlayer)
    }
}
