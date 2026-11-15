package com.velhainfinita.app.data

import kotlinx.coroutines.test.runTest
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

/**
 * M6 + M7.2 na fronteira pública do RankingApi: status HTTP do contrato -> estado da tela.
 * O servidor é simulado por um interceptor do OkHttp (sem rede).
 */
class RankingApiTest {

    private val playerId = "123e4567-e89b-42d3-a456-426614174000"
    private val requests = mutableListOf<Request>()

    private fun api(code: Int, body: String) = api { chain ->
        Response.Builder()
            .request(chain.request())
            .protocol(Protocol.HTTP_1_1)
            .code(code)
            .message("x")
            .body(body.toResponseBody("application/json".toMediaType()))
            .build()
    }

    private fun api(handler: (Interceptor.Chain) -> Response): RankingApi {
        val client = OkHttpClient.Builder()
            .addInterceptor { chain -> requests += chain.request(); handler(chain) }
            .build()
        return RankingApi("http://10.0.2.2:3001", client)
    }

    @Test fun `404 em minha posição é jogador sem ranqueada, não erro`() = runTest {
        val result = api(404, """{"message":"Jogador não encontrado."}""").myPosition(playerId)
        assertTrue(result.isSuccess)
        assertNull(result.getOrThrow().stats)
    }

    // Contrato da rodada 3: id válido sem perfil (nunca jogou ranqueada ou foi excluído) responde 204 sem corpo.
    @Test fun `204 em minha posição é jogador sem ranqueada, igual ao 404`() = runTest {
        val result = api(204, "").myPosition(playerId)
        assertTrue(result.isSuccess)
        assertNull(result.getOrThrow().stats)
    }

    @Test fun `200 em minha posição traz ELO, V-D e posição com nome limpo`() = runTest {
        val body = """{"playerId":"$playerId","name":"Bo‮b​<i>","elo":999,"rankedWins":1,"rankedLosses":1,"rank":2}"""
        val stats = api(200, body).myPosition(playerId).getOrThrow().stats
        assertEquals(MyStats("Bobi", 999, 1, 1, 2), stats)
        assertEquals("/api/player/$playerId", requests.single().url.encodedPath)
    }

    @Test fun `400, 429 e 500 em minha posição viram falha genérica, sem playerId`() = runTest {
        for (code in listOf(400, 429, 500)) {
            val failure = api(code, """{"message":"erro $playerId"}""").myPosition(playerId).exceptionOrNull()
            assertTrue("HTTP $code deveria falhar", failure is RankingUnavailable)
            assertFalse("mensagem expõe o playerId", failure.toString().contains(playerId))
        }
    }

    @Test fun `200 com corpo quebrado em minha posição é falha, não crash`() = runTest {
        assertTrue(api(200, "<html>502</html>").myPosition(playerId).exceptionOrNull() is RankingUnavailable)
    }

    @Test fun `top 10 vazio é sucesso com lista vazia`() = runTest {
        assertEquals(emptyList<RankedPlayer>(), api(200, "[]").leaderboard().getOrThrow())
        assertEquals("/api/player/leaderboard", requests.single().url.encodedPath)
    }

    @Test fun `top 10 com 500 ou 429 é falha`() = runTest {
        for (code in listOf(429, 500)) {
            assertTrue(api(code, """{"message":"Erro ao buscar ranking."}""").leaderboard().exceptionOrNull() is RankingUnavailable)
        }
    }

    @Test fun `queda de rede vira falha genérica sem a mensagem original`() = runTest {
        val failure = api { throw IOException("falhou em http://10.0.2.2:3001/api/player/$playerId") }
            .myPosition(playerId).exceptionOrNull()
        assertTrue(failure is RankingUnavailable)
        assertNull(failure!!.message)
        assertNull(failure.cause)
    }
}
