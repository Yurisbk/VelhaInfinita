package com.velhainfinita.app.game

// Port 1:1 de client/src/utils/gameLogic.ts. Mudou a web? Mude aqui e nos testes espelhados.

enum class Player {
    X, O;

    val other: Player get() = if (this == X) O else X
}

data class GameState(
    val board: List<Player?>,
    /** Peças de cada jogador, da mais antiga para a mais nova. No máximo 3. */
    val queues: Map<Player, List<Int>>,
    val currentPlayer: Player,
    val winner: Player?,
    /** Peça que some na próxima jogada de quem tem a vez (já com 3 peças). */
    val fadingCell: Int?,
)

internal val WIN_COMBOS = listOf(
    listOf(0, 1, 2), listOf(3, 4, 5), listOf(6, 7, 8),
    listOf(0, 3, 6), listOf(1, 4, 7), listOf(2, 5, 8),
    listOf(0, 4, 8), listOf(2, 4, 6),
)

fun checkWinner(board: List<Player?>, player: Player): Boolean =
    WIN_COMBOS.any { line -> line.all { board[it] == player } }

/** As três casas da linha completada, ou lista vazia. */
fun getWinningLine(board: List<Player?>, player: Player): List<Int> =
    WIN_COMBOS.firstOrNull { line -> line.all { board[it] == player } } ?: emptyList()

fun getValidMoves(state: GameState): List<Int> = state.board.indices.filter { state.board[it] == null }

fun createInitialState(): GameState = GameState(
    board = List(9) { null },
    queues = mapOf(Player.X to emptyList(), Player.O to emptyList()),
    currentPlayer = Player.X,
    winner = null,
    fadingCell = null,
)

/**
 * Regra infinita: com 3 peças, a 4ª remove a mais antiga ANTES de checar vitória,
 * então a peça que some nunca compõe a linha vencedora. Jogada inválida devolve o mesmo estado.
 */
fun applyMove(state: GameState, index: Int): GameState {
    if (state.winner != null) return state
    if (index !in 0..8 || state.board[index] != null) return state

    val current = state.currentPlayer
    val board = state.board.toMutableList()
    board[index] = current
    var queue = state.queues.getValue(current) + index
    if (queue.size > 3) {
        board[queue.first()] = null
        queue = queue.drop(1)
    }
    val queues = state.queues + (current to queue)

    if (checkWinner(board, current)) {
        return GameState(board, queues, current, winner = current, fadingCell = null)
    }

    val next = current.other
    val fadingCell = queues.getValue(next).takeIf { it.size == 3 }?.first()
    return GameState(board, queues, next, winner = null, fadingCell = fadingCell)
}

fun isGameOver(state: GameState): Boolean = state.winner != null
