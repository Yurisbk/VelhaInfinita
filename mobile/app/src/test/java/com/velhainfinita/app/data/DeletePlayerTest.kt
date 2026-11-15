package com.velhainfinita.app.data

import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.TimeUnit

/** M11: só 204 conta como excluído; qualquer outra resposta ou queda de rede é erro (nada é apagado no app). */
class DeletePlayerTest {
    private val server = MockWebServer().apply { start() }
    private val playerId = "123e4567-e89b-42d3-a456-426614174000"
    private val api = RankingApi(
        server.url("/").toString(),
        OkHttpClient.Builder().readTimeout(2, TimeUnit.SECONDS).build(),
    )

    @After fun stop() = server.shutdown()

    private suspend fun deleteWith(response: MockResponse): Boolean {
        server.enqueue(response)
        return api.deletePlayer(playerId)
    }

    @Test fun `204 é excluído e usa DELETE na rota do contrato`() = runTest {
        assertTrue(deleteWith(MockResponse().setResponseCode(204)))
        val request = server.takeRequest()
        assertEquals("DELETE", request.method)
        assertEquals("/api/player/$playerId", request.path)
    }

    @Test fun `400 é erro`() = runTest {
        assertFalse(deleteWith(MockResponse().setResponseCode(400).setBody("""{"message":"playerId inválido."}""")))
    }

    @Test fun `404 do servidor sem a rota é erro`() = runTest {
        assertFalse(deleteWith(MockResponse().setResponseCode(404).setBody("Cannot DELETE")))
    }

    @Test fun `500 é erro`() = runTest {
        assertFalse(deleteWith(MockResponse().setResponseCode(500)))
    }

    @Test fun `429 é erro`() = runTest {
        assertFalse(deleteWith(MockResponse().setResponseCode(429)))
    }

    @Test fun `200 não é 204 e conta como erro`() = runTest {
        assertFalse(deleteWith(MockResponse().setResponseCode(200).setBody("{}")))
    }

    @Test fun `queda de rede é erro sem crash`() = runTest {
        assertFalse(deleteWith(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START)))
    }

    @Test fun `servidor fora do ar é erro sem crash`() = runTest {
        server.shutdown()
        assertFalse(api.deletePlayer(playerId))
    }
}
