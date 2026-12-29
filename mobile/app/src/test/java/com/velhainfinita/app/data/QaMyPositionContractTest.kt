package com.velhainfinita.app.data

import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.TimeUnit

/**
 * QA rodada 3 (tarefa 2): contrato novo de GET /api/player/:id por HTTP de verdade (MockWebServer), não por
 * interceptor. 204 sem corpo, como o servidor manda com res.status(204).end(), tem de virar "sem posição".
 */
class QaMyPositionContractTest {
    private val server = MockWebServer().apply { start() }
    private val playerId = "123e4567-e89b-42d3-a456-426614174000"
    private val api = RankingApi(
        server.url("/").toString(),
        OkHttpClient.Builder().readTimeout(2, TimeUnit.SECONDS).build(),
    )

    @After fun stop() = server.shutdown()

    private suspend fun positionWith(response: MockResponse): Result<MyPosition> {
        server.enqueue(response)
        return api.myPosition(playerId)
    }

    @Test fun `204 sem corpo pela rede é sem posição e usa GET na rota do contrato`() = runTest {
        val result = positionWith(MockResponse().setResponseCode(204))
        assertEquals(MyPosition(null), result.getOrThrow())
        val request = server.takeRequest()
        assertEquals("GET", request.method)
        assertEquals("/api/player/$playerId", request.path)
    }

    @Test fun `404 de servidor antigo continua sem posição`() = runTest {
        val result = positionWith(MockResponse().setResponseCode(404).setBody("""{"message":"Jogador não encontrado."}"""))
        assertEquals(MyPosition(null), result.getOrThrow())
    }

    @Test fun `400 é falha, não sem posição`() = runTest {
        val result = positionWith(MockResponse().setResponseCode(400).setBody("""{"message":"ID inválido."}"""))
        assertTrue(result.exceptionOrNull() is RankingUnavailable)
    }

    @Test fun `502 e 503 com corpo HTML de proxy são falha`() = runTest {
        for (code in listOf(502, 503)) {
            val result = positionWith(MockResponse().setResponseCode(code).setBody("<html>Bad Gateway</html>"))
            assertTrue("HTTP $code deveria falhar", result.exceptionOrNull() is RankingUnavailable)
        }
    }

    @Test fun `200 depois de 204 traz os dados (204 não deixa estado preso)`() = runTest {
        assertNull(positionWith(MockResponse().setResponseCode(204)).getOrThrow().stats)
        val body = """{"playerId":"$playerId","name":"Ana","elo":1032,"rankedWins":3,"rankedLosses":1,"rank":5}"""
        val stats = positionWith(MockResponse().setResponseCode(200).setBody(body)).getOrThrow().stats
        assertEquals(MyStats("Ana", 1032, 3, 1, 5), stats)
    }
}
