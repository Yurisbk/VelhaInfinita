package com.velhainfinita.app.game

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

/** Espelho 1:1 de client/src/__tests__/aiLogic.test.ts (6 casos), com Random fixo. */
class AiTest {

    private val random = Random(42)

    // AI – fácil (random)
    @Test fun `fácil retorna um movimento válido`() {
        val state = createInitialState()
        assertTrue(getValidMoves(state).contains(chooseMove(state, Difficulty.EASY, random)))
    }

    @Test fun `fácil funciona mesmo com poucas células disponíveis`() {
        var s = createInitialState()
        for (i in 0..7) if (s.winner == null) s = applyMove(s, i)
        if (s.winner == null) {
            assertTrue(getValidMoves(s).contains(chooseMove(s, Difficulty.EASY, random)))
        }
    }

    // AI – médio
    @Test fun `médio vence imediatamente quando possível`() {
        val state = listOf(0, 3, 1, 4).fold(createInitialState(), ::applyMove)
        // O tem [3,4] → joga 5 para vencer
        val cpuState = state.copy(currentPlayer = Player.O)
        assertEquals(5, chooseMove(cpuState, Difficulty.MEDIUM, random))
    }

    @Test fun `médio bloqueia vitória iminente do oponente`() {
        val state = listOf(0, 6, 1).fold(createInitialState(), ::applyMove) // X pode vencer em 2
        assertEquals(2, chooseMove(state, Difficulty.MEDIUM, random))
    }

    // AI – difícil (minimax)
    @Test fun `difícil retorna um movimento válido`() {
        val state = createInitialState()
        assertTrue(getValidMoves(state).contains(chooseMove(state, Difficulty.HARD, random)))
    }

    @Test fun `difícil vence imediatamente quando possível`() {
        val state = listOf(0, 3, 1, 4).fold(createInitialState(), ::applyMove)
        val cpuState = state.copy(currentPlayer = Player.X)
        assertEquals(2, chooseMove(cpuState, Difficulty.HARD, random))
    }
}
