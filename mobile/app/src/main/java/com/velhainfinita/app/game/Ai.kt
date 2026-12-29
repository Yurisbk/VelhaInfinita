package com.velhainfinita.app.game

import kotlin.random.Random

// Port 1:1 de client/src/utils/aiLogic.ts.

enum class Difficulty { EASY, MEDIUM, HARD, INSANE }

/** Pesos posicionais: centro > cantos > bordas. */
private val POSITION_WEIGHTS = intArrayOf(3, 2, 3, 2, 4, 2, 3, 2, 3)

private fun randomMove(state: GameState, random: Random): Int = getValidMoves(state).random(random)

/** Avaliação heurística de um tabuleiro não terminal. */
private fun evaluateBoard(board: List<Player?>, aiPlayer: Player, aggressiveness: Int): Int {
    val opponent = aiPlayer.other
    var score = 0
    for (line in WIN_COMBOS) {
        val aiCount = line.count { board[it] == aiPlayer }
        val oppCount = line.count { board[it] == opponent }
        if (aiCount > 0 && oppCount == 0) {
            score += if (aiCount == 2) aggressiveness * 2 else aggressiveness
        } else if (oppCount > 0 && aiCount == 0) {
            score -= if (oppCount == 2) aggressiveness * 2 else aggressiveness
        }
    }
    for (i in 0 until 9) {
        if (board[i] == aiPlayer) score += POSITION_WEIGHTS[i]
        else if (board[i] == opponent) score -= POSITION_WEIGHTS[i]
    }
    return score
}

/** Placar terminal, ajustado pela profundidade para preferir vitórias rápidas. */
private fun scoreState(state: GameState, maximizingPlayer: Player, depth: Int, aggressiveness: Int): Int = when (state.winner) {
    maximizingPlayer -> (100 + depth) * aggressiveness
    null -> 0
    else -> -(100 + depth) * aggressiveness
}

// Int.MIN_VALUE/MAX_VALUE fazem o papel de -Infinity/Infinity da web: os placares nunca chegam perto.
private fun minimax(
    state: GameState,
    depth: Int,
    alphaIn: Int,
    betaIn: Int,
    isMaximizing: Boolean,
    aiPlayer: Player,
    aggressiveness: Int,
): Int {
    val terminal = scoreState(state, aiPlayer, depth, aggressiveness)
    if (terminal != 0) return terminal
    if (depth == 0) return evaluateBoard(state.board, aiPlayer, aggressiveness)

    val moves = getValidMoves(state)
    if (moves.isEmpty()) return 0

    var alpha = alphaIn
    var beta = betaIn
    if (isMaximizing) {
        var best = Int.MIN_VALUE
        for (move in moves) {
            best = maxOf(best, minimax(applyMove(state, move), depth - 1, alpha, beta, false, aiPlayer, aggressiveness))
            alpha = maxOf(alpha, best)
            if (beta <= alpha) break
        }
        return best
    } else {
        var best = Int.MAX_VALUE
        for (move in moves) {
            best = minOf(best, minimax(applyMove(state, move), depth - 1, alpha, beta, true, aiPlayer, aggressiveness))
            beta = minOf(beta, best)
            if (beta <= alpha) break
        }
        return best
    }
}

private fun bestMove(state: GameState, depth: Int, aggressiveness: Int): Int {
    val aiPlayer = state.currentPlayer
    // Centro e cantos primeiro melhoram a poda (ordenação estável, como o sort do JS).
    val sorted = getValidMoves(state).sortedByDescending { POSITION_WEIGHTS[it] }
    var bestScore = Int.MIN_VALUE
    var best = sorted[0]
    for (move in sorted) {
        val score = minimax(applyMove(state, move), depth, Int.MIN_VALUE, Int.MAX_VALUE, false, aiPlayer, aggressiveness)
        if (score > bestScore) {
            bestScore = score
            best = move
        }
    }
    return best
}

/** Médio: vence se puder, bloqueia vitória do oponente, senão aleatório. */
private fun mediumMove(state: GameState, random: Random): Int {
    val aiPlayer = state.currentPlayer
    val opponent = aiPlayer.other
    val moves = getValidMoves(state)

    for (move in moves) {
        if (applyMove(state, move).winner == aiPlayer) return move
    }
    for (move in moves) {
        val testBoard = state.board.toMutableList()
        testBoard[move] = opponent
        if (checkWinner(testBoard, opponent)) return move
    }
    return randomMove(state, random)
}

/**
 * M15/P6: tabela de abertura do "insane". No tabuleiro quase vazio a busca de profundidade 12 leva ~260 ms (JVM), então
 * as 10 primeiras posições (vazio com a CPU de X; as 9 depois de uma jogada de X, com a CPU de O) vêm prontas.
 * Os valores foram gerados por [insaneSearch] (a IA é determinística) e o OpeningBookTest garante que continuam iguais
 * ao cálculo. A chave é o estado completo (board, queues, currentPlayer), montado pelas próprias regras.
 */
internal val OPENING_BOOK: Map<GameState, Int> = buildMap {
    put(createInitialState(), 1)
    val replyToX = intArrayOf(4, 6, 4, 2, 0, 0, 4, 0, 4) // resposta de O à jogada de X na casa i
    for (i in 0..8) put(applyMove(createInitialState(), i), replyToX[i])
}

/** Escolhe a jogada da CPU. [random] é injetável para os testes. */
fun chooseMove(state: GameState, difficulty: Difficulty, random: Random = Random.Default): Int = when (difficulty) {
    Difficulty.EASY -> randomMove(state, random)
    Difficulty.MEDIUM -> mediumMove(state, random)
    Difficulty.HARD -> bestMove(state, 9, 1)
    Difficulty.INSANE -> OPENING_BOOK[state] ?: insaneSearch(state)
}

/** Busca completa do "insane" (profundidade 12), sem tabela: usada pelo jogo fora da abertura e pelos testes. */
internal fun insaneSearch(state: GameState): Int = bestMove(state, 12, 2)
