package com.velhainfinita.app.online

import com.velhainfinita.app.data.ELO_DELTA_RANGE
import com.velhainfinita.app.data.ELO_RANGE
import com.velhainfinita.app.data.QUEUE_POSITION_RANGE
import com.velhainfinita.app.data.intIn
import com.velhainfinita.app.data.PlacementGame
import com.velhainfinita.app.data.PlacementProgress
import com.velhainfinita.app.data.difficultyOf
import com.velhainfinita.app.data.isJsonNull
import com.velhainfinita.app.data.parsePlacementGame
import com.velhainfinita.app.data.parsePlacementProgress
import com.velhainfinita.app.game.Difficulty
import com.velhainfinita.app.data.playerOf
import com.velhainfinita.app.game.GameState
import com.velhainfinita.app.game.Player
import com.velhainfinita.app.security.displayName
import org.json.JSONArray
import org.json.JSONObject

// Parsers dos eventos do socket (M7.2). Recebem o 1º argumento cru do evento; null = descartar.

/** [placement]: partidas de classificação feitas, já contando esta (ausente depois de classificado). */
data class EloChange(val newElo: Int, val delta: Int, val placement: PlacementProgress? = null)

/** [opponentBot]: nível da CPU numa partida de classificação · [placement]: qual partida de classificação é esta. */
data class GameStart(
    val symbol: Player,
    val opponentName: String,
    val opponentBot: Difficulty? = null,
    val placement: PlacementGame? = null,
)

/** [winner] null = o adversário saiu depois do fim (sem vitória por abandono). */
data class OpponentLeftPayload(val winner: Player?)

private fun queueOf(value: Any?): List<Int>? {
    val arr = value as? JSONArray ?: return null
    if (arr.length() > 3) return null
    return (0 until arr.length()).map { intIn(arr.opt(it), 0..8) ?: return null }
}

fun parseGameState(arg: Any?): GameState? {
    val o = arg as? JSONObject ?: return null
    if (!o.has("winner") || !o.has("fadingCell")) return null

    val boardArr = o.opt("board") as? JSONArray ?: return null
    if (boardArr.length() != 9) return null
    val board = ArrayList<Player?>(9)
    for (i in 0 until 9) {
        val cell = boardArr.opt(i)
        board += if (isJsonNull(cell)) null else playerOf(cell) ?: return null
    }

    val queues = o.opt("queues") as? JSONObject ?: return null
    val queueX = queueOf(queues.opt("X")) ?: return null
    val queueO = queueOf(queues.opt("O")) ?: return null
    val current = playerOf(o.opt("currentPlayer")) ?: return null
    val winnerRaw = o.opt("winner")
    val winner = if (isJsonNull(winnerRaw)) null else playerOf(winnerRaw) ?: return null
    val fadingRaw = o.opt("fadingCell")
    val fading = if (isJsonNull(fadingRaw)) null else intIn(fadingRaw, 0..8) ?: return null

    return GameState(board, mapOf(Player.X to queueX, Player.O to queueO), current, winner, fading)
}

fun parseGameStart(arg: Any?): GameStart? {
    val o = arg as? JSONObject ?: return null
    val symbol = playerOf(o.opt("symbol")) ?: return null
    // Campos novos opcionais: valor estranho vira null, sem descartar o evento.
    return GameStart(symbol, displayName(o.opt("opponentName")), difficultyOf(o.opt("opponentBot")), parsePlacementGame(o.opt("placement")))
}

fun parseEloChange(arg: Any?): EloChange? {
    val o = arg as? JSONObject ?: return null
    val newElo = intIn(o.opt("newElo"), ELO_RANGE) ?: return null
    val delta = intIn(o.opt("delta"), ELO_DELTA_RANGE) ?: return null
    return EloChange(newElo, delta, parsePlacementProgress(o.opt("placement")))
}

fun parseOpponentLeft(arg: Any?): OpponentLeftPayload? {
    val o = arg as? JSONObject ?: return null
    if (!o.has("winner")) return null
    val raw = o.opt("winner")
    return OpponentLeftPayload(if (isJsonNull(raw)) null else playerOf(raw) ?: return null)
}

fun parseQueuePosition(arg: Any?): Int? = intIn((arg as? JSONObject)?.opt("position"), QUEUE_POSITION_RANGE)
