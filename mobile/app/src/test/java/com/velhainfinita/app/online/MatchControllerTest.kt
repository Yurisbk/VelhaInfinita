package com.velhainfinita.app.online

import com.velhainfinita.app.data.PlacementGame
import com.velhainfinita.app.data.PlacementProgress
import com.velhainfinita.app.game.Difficulty
import com.velhainfinita.app.game.Player
import com.velhainfinita.app.game.createInitialState
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private class FakeTransport : MatchTransport {
    private var listener: ((String, Any?) -> Unit)? = null
    val emitted = mutableListOf<Pair<String, Any?>>()
    var connects = 0
    var disconnects = 0

    override fun setListener(listener: (event: String, arg: Any?) -> Unit) { this.listener = listener }
    override fun connect() { connects++ }
    override fun disconnect() { disconnects++ }
    override fun emit(event: String, payload: Any?) { emitted += event to payload }

    fun fire(event: String, arg: Any? = null) = listener!!.invoke(event, arg)
}

private fun json(text: String) = JSONObject(text)

private const val EMPTY_BOARD = """[null,null,null,null,null,null,null,null,null]"""
private const val X_WINS =
    """{"board":["X","X","X","O","O",null,null,null,null],"queues":{"X":[0,1,2],"O":[3,4]},"currentPlayer":"X","winner":"X","fadingCell":null}"""

@OptIn(ExperimentalCoroutinesApi::class)
class MatchControllerTest {

    private val transport = FakeTransport()

    private fun TestScope.controller() = MatchController(transport, backgroundScope).also {
        it.start()
        transport.fire("connect")
    }

    private fun TestScope.playing(symbol: String = "X"): MatchController = controller().also {
        transport.fire("game_start", json("""{"symbol":"$symbol","opponentName":"Bia"}"""))
        transport.fire("game_update", json("""{"board":$EMPTY_BOARD,"queues":{"X":[],"O":[]},"currentPlayer":"X","winner":null,"fadingCell":null}"""))
    }

    // Conexão e cold start
    @Test fun `conecta e avisa que o servidor está acordando depois de 5 s`() = runTest(UnconfinedTestDispatcher()) {
        val c = MatchController(transport, backgroundScope)
        c.start()
        assertEquals(1, transport.connects)
        assertEquals(ConnectionStatus.CONNECTING, c.state.value.connection)
        advanceTimeBy(5_001)
        assertEquals(ConnectionStatus.WAKING, c.state.value.connection)
        transport.fire("connect")
        assertEquals(ConnectionStatus.CONNECTED, c.state.value.connection)
    }

    @Test fun `tentar de novo reabre a conexão`() = runTest(UnconfinedTestDispatcher()) {
        val c = MatchController(transport, backgroundScope)
        c.start()
        c.retry()
        assertEquals(1, transport.disconnects)
        assertEquals(2, transport.connects)
    }

    // Eventos do servidor
    @Test fun `game_start entra em jogo com símbolo e nome limpo do adversário`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        transport.fire("game_start", json("""{"symbol":"O","opponentName":"Bi\u202Ea"}"""))
        val s = c.state.value
        assertEquals(MatchPhase.PLAYING, s.phase)
        assertEquals(Player.O, s.mySymbol)
        assertEquals("Bia", s.opponentName)
        assertEquals(createInitialState(), s.game)
        assertFalse(s.isMyTurn) // X começa
    }

    @Test fun `game_update com vencedor encerra a partida`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("game_update", json(X_WINS))
        val s = c.state.value
        assertEquals(MatchPhase.ENDED, s.phase)
        assertEquals(Player.X, s.game.winner)
        assertEquals(listOf(0, 1, 2), s.game.queues.getValue(Player.X))
    }

    @Test fun `opponent_left com winner é vitória por abandono`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("opponent_left", json("""{"winner":"X"}"""))
        val s = c.state.value
        assertEquals(MatchPhase.ENDED, s.phase)
        assertEquals(OpponentLeft.ABANDONED, s.opponentLeft)
        assertEquals(Player.X, s.game.winner)
        assertNull(s.game.fadingCell)
    }

    @Test fun `opponent_left sem winner é saída depois do fim`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("game_update", json(X_WINS))
        c.requestRematch()
        transport.fire("opponent_left", json("""{"winner":null}"""))
        val s = c.state.value
        assertEquals(MatchPhase.ENDED, s.phase)
        assertEquals(OpponentLeft.LEFT, s.opponentLeft)
        assertEquals(RematchState.IDLE, s.rematch)
    }

    @Test fun `elo_update guarda a variação`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("game_update", json(X_WINS))
        transport.fire("elo_update", json("""{"newElo":1016,"delta":16}"""))
        assertEquals(EloChange(1016, 16), c.state.value.eloChange)
    }

    @Test fun `game_start contra a CPU guarda o nível e a partida de classificação`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        transport.fire("game_start", json("""{"symbol":"X","opponentName":"CPU","opponentBot":"hard","placement":{"game":2,"total":5}}"""))
        val s = c.state.value
        assertEquals(MatchPhase.PLAYING, s.phase)
        assertEquals(Difficulty.HARD, s.opponentBot)
        assertEquals(PlacementGame(2, 5), s.placement)
    }

    @Test fun `game_start com campos novos estranhos não descarta o evento`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        transport.fire("game_start", json("""{"symbol":"O","opponentName":"Bia","opponentBot":"godlike","placement":{"game":9,"total":5}}"""))
        val s = c.state.value
        assertEquals(MatchPhase.PLAYING, s.phase)
        assertNull(s.opponentBot)
        assertNull(s.placement)
    }

    @Test fun `elo_update de classificação guarda o progresso`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("game_update", json(X_WINS))
        transport.fire("elo_update", json("""{"newElo":1032,"delta":32,"placement":{"played":1,"total":5}}"""))
        assertEquals(EloChange(1032, 32, PlacementProgress(1, 5)), c.state.value.eloChange)
    }

    @Test fun `sair da partida limpa CPU e classificação`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        transport.fire("game_start", json("""{"symbol":"X","opponentName":"CPU","opponentBot":"easy","placement":{"game":1,"total":5}}"""))
        c.leave()
        assertNull(c.state.value.opponentBot)
        assertNull(c.state.value.placement)
    }

    @Test fun `queue_timeout volta ao início com aviso`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        c.search(QueueKind.QUICK, "Ana", Player.X)
        transport.fire("queue_joined", json("""{"position":2}"""))
        assertEquals(2, c.state.value.queuePosition)
        transport.fire("queue_timeout")
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
        assertEquals(MatchError.QueueTimeout, c.state.value.error)
    }

    @Test fun `error do servidor aparece e some em 5 s`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("error", "Não é sua vez.")
        assertEquals(MatchError.Server("Não é sua vez."), c.state.value.error)
        assertEquals(MatchPhase.PLAYING, c.state.value.phase)
        advanceTimeBy(5_001)
        assertNull(c.state.value.error)
    }

    @Test fun `error durante a busca volta ao início`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        c.search(QueueKind.QUICK, "Ana", Player.X)
        transport.fire("error", "Você já está em uma partida.")
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
    }

    @Test fun `queda da conexão no meio da partida volta ao início`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("disconnect", "transport close")
        val s = c.state.value
        assertEquals(MatchPhase.IDLE, s.phase)
        assertNull(s.mySymbol)
        assertEquals(MatchError.ConnectionLost, s.error)
        assertEquals(ConnectionStatus.CONNECTING, s.connection)
    }

    @Test fun `queda sem partida não mostra erro`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        transport.fire("disconnect", "ping timeout")
        assertNull(c.state.value.error)
        assertEquals(ConnectionStatus.CONNECTING, c.state.value.connection)
    }

    @Test fun `servidor que derruba o socket força reconexão`() = runTest(UnconfinedTestDispatcher()) {
        controller()
        transport.fire("disconnect", "io server disconnect")
        assertEquals(2, transport.connects)
    }

    @Test fun `revanche pedida, recebida e expirada`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        transport.fire("game_update", json(X_WINS))
        transport.fire("rematch_requested")
        assertEquals(RematchState.OPPONENT_WANTS, c.state.value.rematch)
        transport.fire("rematch_expired")
        assertEquals(RematchState.IDLE, c.state.value.rematch)
        c.requestRematch()
        assertEquals(RematchState.WAITING, c.state.value.rematch)
        assertEquals("request_rematch" to null, transport.emitted.last())
        transport.fire("game_start", json("""{"symbol":"O","opponentName":"Bia"}"""))
        assertEquals(MatchPhase.PLAYING, c.state.value.phase)
        assertEquals(Player.O, c.state.value.mySymbol)
        assertEquals(RematchState.IDLE, c.state.value.rematch)
    }

    @Test fun `room_created mostra o código`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        c.createRoom("Ana", Player.O)
        assertEquals("create_room" to mapOf("name" to "Ana", "symbol" to "O"), transport.emitted.last())
        transport.fire("room_created", "AB23")
        assertEquals(MatchPhase.WAITING, c.state.value.phase)
        assertEquals("AB23", c.state.value.roomCode)
    }

    // Ações do jogador
    @Test fun `entrar com código inválido não emite nada`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        assertFalse(c.joinRoom("AB1", "Ana"))
        assertFalse(c.joinRoom("ABCI", "Ana"))
        assertTrue(transport.emitted.isEmpty())
        assertTrue(c.joinRoom(" ab23 ", "Ana"))
        assertEquals("join_room" to mapOf("code" to "AB23", "name" to "Ana"), transport.emitted.last())
    }

    @Test fun `ranqueada envia playerId e recusa id inválido`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        c.search(QueueKind.RANKED, "Ana", Player.X, playerId = "bad id!")
        assertTrue(transport.emitted.isEmpty())
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
        val id = "123e4567-e89b-42d3-a456-426614174000"
        c.search(QueueKind.RANKED, "Ana", Player.X, playerId = id)
        assertEquals("join_ranked_queue" to mapOf("name" to "Ana", "symbol" to "X", "playerId" to id), transport.emitted.last())
        assertEquals(MatchPhase.SEARCHING, c.state.value.phase)
        c.cancelSearch()
        assertEquals("leave_queue" to null, transport.emitted.last())
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
    }

    @Test fun `só joga na própria vez`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing(symbol = "O")
        c.move(4)
        assertTrue(transport.emitted.none { it.first == "make_move" })
        transport.fire("game_update", json("""{"board":[null,null,null,null,"X",null,null,null,null],"queues":{"X":[4],"O":[]},"currentPlayer":"O","winner":null,"fadingCell":null}"""))
        c.move(0)
        assertEquals("make_move" to 0, transport.emitted.last())
    }

    @Test fun `sair emite leave_room e volta ao início`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        c.leave()
        assertEquals("leave_room" to null, transport.emitted.last())
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
    }

    // Segundo plano (decisão 11)
    @Test fun `segundo plano por mais de 60 s abandona a partida`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        c.onBackground()
        advanceTimeBy(59_000)
        assertEquals(MatchPhase.PLAYING, c.state.value.phase)
        advanceTimeBy(1_001)
        assertEquals("leave_room" to null, transport.emitted.last())
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
    }

    @Test fun `voltar antes de 60 s mantém a partida`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        c.onBackground()
        advanceTimeBy(30_000)
        c.onForeground()
        advanceTimeBy(60_000)
        assertEquals(MatchPhase.PLAYING, c.state.value.phase)
        assertTrue(transport.emitted.none { it.first == "leave_room" })
    }

    // Android 15+: a rede cai ~5 s depois do HOME; o aviso tem de estar lá quando o jogador voltar.
    @Test fun `queda em segundo plano mantém o aviso até voltar e some 5 s depois`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        c.onBackground()
        advanceTimeBy(5_000)
        transport.fire("disconnect", "transport error")
        advanceTimeBy(25_000)
        assertEquals(MatchError.ConnectionLost, c.state.value.error)
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
        c.onForeground()
        advanceTimeBy(4_000)
        assertEquals(MatchError.ConnectionLost, c.state.value.error)
        advanceTimeBy(1_001)
        assertNull(c.state.value.error)
    }

    @Test fun `segundo plano durante a busca sai da fila`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        c.search(QueueKind.QUICK, "Ana", Player.X)
        c.onBackground()
        advanceTimeBy(60_001)
        assertEquals("leave_queue" to null, transport.emitted.last())
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
    }

    // M7.2 / M7.6: payloads malformados são descartados sem crash e sem mudar o estado.
    // Cada variante muda um campo de um game_update válido que, se aceito, mudaria o estado.
    private fun update(
        board: String = """[null,null,null,null,"X",null,null,null,null]""",
        queues: String = """{"X":[4],"O":[]}""",
        current: String = "\"O\"",
        winner: String? = "null",
        fading: String? = "null",
    ): JSONObject {
        val fields = mutableListOf(""""board":$board""", """"queues":$queues""", """"currentPlayer":$current""")
        if (winner != null) fields += """"winner":$winner"""
        if (fading != null) fields += """"fadingCell":$fading"""
        return json(fields.joinToString(",", "{", "}"))
    }

    @Test fun `game_update e outros eventos malformados não mudam a partida`() = runTest(UnconfinedTestDispatcher()) {
        val c = playing()
        val before = c.state.value
        val bad = listOf(
            "game_update" to update(board = """[null,null,null,null,"X",null,null,null]"""),
            "game_update" to update(board = """[null,null,null,null,"X",null,null,null,null,null]"""),
            "game_update" to update(board = """["Z",null,null,null,"X",null,null,null,null]"""),
            "game_update" to update(board = """[1,null,null,null,"X",null,null,null,null]"""),
            "game_update" to update(board = "\"XXX\""),
            "game_update" to update(queues = """{"X":[9],"O":[]}"""),
            "game_update" to update(queues = """{"X":[-1],"O":[]}"""),
            "game_update" to update(queues = """{"X":[1.5],"O":[]}"""),
            "game_update" to update(queues = """{"X":[0,1,2,4],"O":[]}"""),
            "game_update" to update(queues = """{"X":[4]}"""),
            "game_update" to update(current = "\"Y\""),
            "game_update" to update(current = "null"),
            "game_update" to update(winner = "\"Q\""),
            "game_update" to update(winner = null),
            "game_update" to update(fading = "10"),
            "game_update" to update(fading = "\"4\""),
            "game_update" to update(fading = null),
            "game_update" to "não é json",
            "game_update" to null,
            "game_start" to json("""{"symbol":"Z","opponentName":"Eve"}"""),
            "game_start" to json("""{"opponentName":"Eve"}"""),
            "elo_update" to json("""{"newElo":"1016","delta":16}"""),
            "elo_update" to json("""{"newElo":1e12,"delta":16}"""),
            "elo_update" to json("""{"newElo":1016,"delta":5000}"""),
            "elo_update" to json("""{"newElo":1016}"""),
            "opponent_left" to json("""{"winner":"Z"}"""),
            "opponent_left" to json("""{}"""),
            "opponent_left" to 42,
            "error" to 42,
            "error" to "",
            "error" to "\u200B\u202E\n",
            "evento_desconhecido" to json("""{"x":1}"""),
        )
        for ((event, payload) in bad) transport.fire(event, payload)
        assertEquals(before, c.state.value)

        transport.fire("game_update", update()) // a base válida muda o estado: as variantes acima testam algo
        assertEquals(Player.X, c.state.value.game.board[4])
    }

    @Test fun `queue_joined malformado mantém a posição`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        c.search(QueueKind.QUICK, "Ana", Player.X)
        for (bad in listOf("""{"position":-1}""", """{"position":"2"}""", """{"position":1.5}""", """{}""")) {
            transport.fire("queue_joined", json(bad))
        }
        transport.fire("queue_joined", "2")
        assertEquals(1, c.state.value.queuePosition)
        assertEquals(MatchPhase.SEARCHING, c.state.value.phase)
    }

    @Test fun `room_created com código inválido é ignorado`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        for (bad in listOf<Any?>("IIII", "ab23", "AB2", 123, null, json("""{"code":"AB23"}"""))) {
            transport.fire("room_created", bad)
        }
        assertEquals(MatchPhase.IDLE, c.state.value.phase)
        assertEquals("", c.state.value.roomCode)
    }

    @Test fun `eventos de partida fora de partida são ignorados`() = runTest(UnconfinedTestDispatcher()) {
        val c = controller()
        val before = c.state.value
        transport.fire("game_update", json(X_WINS))
        transport.fire("opponent_left", json("""{"winner":"X"}"""))
        transport.fire("rematch_requested")
        transport.fire("elo_update", json("""{"newElo":1016,"delta":16}"""))
        assertEquals(before, c.state.value)
    }
}
