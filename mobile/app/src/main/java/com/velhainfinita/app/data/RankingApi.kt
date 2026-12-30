package com.velhainfinita.app.data

import com.velhainfinita.app.AppLog
import com.velhainfinita.app.security.displayName
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException

data class RankedPlayer(val name: String, val elo: Int, val wins: Int, val losses: Int)

/** [rank] null = ainda em classificação ([placement] diz quantas partidas faltam). */
data class MyStats(
    val name: String,
    val elo: Int,
    val wins: Int,
    val losses: Int,
    val rank: Int?,
    val placement: PlacementProgress? = null,
)

/** [stats] null = 204 (ou 404, por robustez): o jogador nunca jogou uma ranqueada ou foi excluído. */
data class MyPosition(val stats: MyStats?)

/** Falha genérica de propósito: sem URL, sem playerId, sem mensagem da exceção original. */
class RankingUnavailable : Exception()

private const val LEADERBOARD_MAX = 10
private const val MAX_BODY_BYTES = 256L * 1024

private fun parseRankedPlayer(value: Any?): RankedPlayer? {
    val o = value as? JSONObject ?: return null
    val name = o.opt("name") as? String ?: return null
    return RankedPlayer(
        name = displayName(name),
        elo = intIn(o.opt("elo"), ELO_RANGE) ?: return null,
        wins = intIn(o.opt("rankedWins"), COUNT_RANGE) ?: return null,
        losses = intIn(o.opt("rankedLosses"), COUNT_RANGE) ?: return null,
    )
}

/** Top 10. Entradas malformadas são descartadas; null se a resposta inteira não servir. */
fun parseLeaderboard(body: String): List<RankedPlayer>? {
    val arr = try { JSONArray(body) } catch (_: JSONException) { return null }
    return (0 until arr.length()).mapNotNull { parseRankedPlayer(arr.opt(it)) }.take(LEADERBOARD_MAX)
}

/** Resposta de GET /player/{id}. O playerId da resposta é ignorado (nunca vai para a tela). */
fun parseMyStats(body: String): MyStats? {
    val o = try { JSONObject(body) } catch (_: JSONException) { return null }
    val player = parseRankedPlayer(o) ?: return null
    // Em classificação o servidor manda placement e não manda rank; fora dela, rank é obrigatório.
    val placement = parsePlacementProgress(o.opt("placement"))
    val rank = intIn(o.opt("rank"), RANK_RANGE)
    if (rank == null && placement == null) return null
    return MyStats(player.name, player.elo, player.wins, player.losses, rank, placement)
}

class RankingApi(serverUrl: String, private val http: OkHttpClient) {
    private val base: HttpUrl = serverUrl.toHttpUrl()

    /** Cold start do Render: acorda o servidor ao abrir o app, sem esperar resposta. */
    fun warmUp() {
        val url = base.newBuilder().addPathSegments("api/health").build()
        http.newCall(Request.Builder().url(url).build()).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) = AppLog.d("warm-up falhou: ${e.javaClass.simpleName}")
            override fun onResponse(call: Call, response: Response) = response.close()
        })
    }

    suspend fun leaderboard(): Result<List<RankedPlayer>> =
        get(base.newBuilder().addPathSegments("api/player/leaderboard").build()) { code, body ->
            if (code == 200) parseLeaderboard(body) else null
        }

    suspend fun myPosition(playerId: String): Result<MyPosition> =
        get(base.newBuilder().addPathSegments("api/player").addPathSegment(playerId).build()) { code, body ->
            when (code) {
                200 -> parseMyStats(body)?.let(::MyPosition)
                204, 404 -> MyPosition(null)
                else -> null
            }
        }

    /** M11: DELETE /api/player/{id}. true só com 204; qualquer outra resposta (inclusive 404) ou erro de rede = false. */
    suspend fun deletePlayer(playerId: String): Boolean = withContext(Dispatchers.IO) {
        val url = base.newBuilder().addPathSegments("api/player").addPathSegment(playerId).build()
        try {
            http.newCall(Request.Builder().url(url).delete().build()).execute().use { response ->
                (response.code == 204).also { if (!it) AppLog.w("Exclusão recusada: HTTP ${response.code}") }
            }
        } catch (e: IOException) {
            AppLog.w("Exclusão indisponível: ${e.javaClass.simpleName}")
            false
        }
    }

    private suspend fun <T : Any> get(url: HttpUrl, parse: (code: Int, body: String) -> T?): Result<T> =
        withContext(Dispatchers.IO) {
            try {
                http.newCall(Request.Builder().url(url).build()).execute().use { response ->
                    val parsed = parse(response.code, response.peekBody(MAX_BODY_BYTES).string())
                    if (parsed != null) Result.success(parsed)
                    else Result.failure<T>(RankingUnavailable()).also { AppLog.w("Resposta do ranking descartada: HTTP ${response.code}") }
                }
            } catch (e: IOException) {
                AppLog.w("Ranking indisponível: ${e.javaClass.simpleName}")
                Result.failure(RankingUnavailable())
            }
        }
}
