package com.velhainfinita.app.data

import com.velhainfinita.app.game.Player
import org.json.JSONObject

// M7.2: leitura defensiva. Qualquer tipo errado ou valor fora de faixa vira null e o payload é descartado.

val ELO_RANGE = -10_000..10_000
val ELO_DELTA_RANGE = -1_000..1_000
val COUNT_RANGE = 0..10_000_000
val RANK_RANGE = 1..10_000_000
val QUEUE_POSITION_RANGE = 1..100_000

/** JSON null explícito (org.json usa JSONObject.NULL) ou ausente. */
fun isJsonNull(value: Any?): Boolean = value == null || value === JSONObject.NULL

/** Inteiro exato dentro da faixa; rejeita texto, fração, NaN e números gigantes. */
fun intIn(value: Any?, range: IntRange): Int? {
    val d = (value as? Number)?.toDouble() ?: return null
    if (d.isNaN() || d % 1.0 != 0.0 || d < range.first || d > range.last) return null
    return d.toInt()
}

fun playerOf(value: Any?): Player? = when (value) {
    "X" -> Player.X
    "O" -> Player.O
    else -> null
}
