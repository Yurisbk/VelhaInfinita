package com.velhainfinita.app.game

import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * M15/P6: a jogada da CPU no "insane" (minimax profundidade 12) não pode travar a partida.
 * p99 ≤ 100 ms na JVM, sobre posições fixas: abertura, meio de jogo e 3 peças de cada lado (com peça que vai sumir).
 */
class AiPerformanceTest {

    private fun after(vararg moves: Int) = moves.fold(createInitialState(), ::applyMove)

    private val positions = listOf(
        "abertura (X)" to createInitialState(),
        "abertura (O responde ao centro)" to after(4),
        "abertura (O responde ao canto)" to after(0),
        "meio (2x1)" to after(4, 0, 8),
        "meio (2x2)" to after(4, 0, 8, 2),
        "meio (3x2)" to after(0, 3, 1, 4, 8),
        "3x3 com peça sumindo" to after(0, 3, 1, 4, 8, 6),
        "3x3 depois do sumiço" to after(0, 3, 1, 4, 8, 6, 2),
        "3x3 cheio de ameaças" to after(4, 0, 2, 6, 3, 5),
        "3x3 lado" to after(1, 4, 7, 0, 3, 8),
    )

    @Test fun `insane responde em p99 de no máximo 100 ms`() {
        repeat(3) { positions.forEach { (_, s) -> chooseMove(s, Difficulty.INSANE) } } // aquece o JIT
        val samples = mutableListOf<Double>()
        val worst = mutableMapOf<String, Double>()
        repeat(10) {
            for ((name, state) in positions) {
                val start = System.nanoTime()
                chooseMove(state, Difficulty.INSANE)
                val ms = (System.nanoTime() - start) / 1e6
                samples += ms
                worst[name] = maxOf(worst[name] ?: 0.0, ms)
            }
        }
        samples.sort()
        val p50 = samples[samples.size / 2]
        val p99 = samples[(samples.size * 99 / 100).coerceAtMost(samples.size - 1)]
        println("IA insane: n=${samples.size} p50=%.1f ms p99=%.1f ms max=%.1f ms".format(p50, p99, samples.last()))
        worst.forEach { (name, ms) -> println("  pior caso %-34s %.1f ms".format(name, ms)) }
        assertTrue("p99 da IA insane = %.1f ms (meta ≤ 100 ms)".format(p99), p99 <= 100.0)
    }
}
