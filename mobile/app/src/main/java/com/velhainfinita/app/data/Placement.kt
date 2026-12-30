package com.velhainfinita.app.data

import com.velhainfinita.app.game.Difficulty
import org.json.JSONObject

/** Classificação da ranqueada: [played] de [total] partidas feitas (GET /player/{id} e elo_update). */
data class PlacementProgress(val played: Int, val total: Int)

/** Partida de classificação em jogo: [game] de [total] (game_start). */
data class PlacementGame(val game: Int, val total: Int)

private val PLACEMENT_TOTAL_RANGE = 1..100

fun parsePlacementProgress(value: Any?): PlacementProgress? {
    val o = value as? JSONObject ?: return null
    val total = intIn(o.opt("total"), PLACEMENT_TOTAL_RANGE) ?: return null
    val played = intIn(o.opt("played"), 0..total) ?: return null
    return PlacementProgress(played, total)
}

fun parsePlacementGame(value: Any?): PlacementGame? {
    val o = value as? JSONObject ?: return null
    val total = intIn(o.opt("total"), PLACEMENT_TOTAL_RANGE) ?: return null
    val game = intIn(o.opt("game"), 1..total) ?: return null
    return PlacementGame(game, total)
}

/** Nível da CPU mandado pelo servidor ("easy"…"insane"); qualquer outro valor = null. */
fun difficultyOf(value: Any?): Difficulty? = when (value) {
    "easy" -> Difficulty.EASY
    "medium" -> Difficulty.MEDIUM
    "hard" -> Difficulty.HARD
    "insane" -> Difficulty.INSANE
    else -> null
}
