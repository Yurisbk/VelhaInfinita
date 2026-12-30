package com.velhainfinita.app.online

import com.velhainfinita.app.AppLog
import com.velhainfinita.app.data.PlacementGame
import com.velhainfinita.app.game.Difficulty
import com.velhainfinita.app.game.GameState
import com.velhainfinita.app.game.Player
import com.velhainfinita.app.game.createInitialState
import com.velhainfinita.app.security.isValidPlayerId
import com.velhainfinita.app.security.isValidRoomCode
import com.velhainfinita.app.security.normalizeRoomCode
import com.velhainfinita.app.security.serverMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class MatchPhase { IDLE, SEARCHING, WAITING, PLAYING, ENDED }
enum class RematchState { IDLE, WAITING, OPPONENT_WANTS }

/** ABANDONED: saiu no meio (você vence) · LEFT: saiu depois do fim. */
enum class OpponentLeft { ABANDONED, LEFT }

/** WAKING: ainda sem conexão depois de 5 s (cold start do Render). */
enum class ConnectionStatus { CONNECTING, WAKING, CONNECTED }
enum class QueueKind { QUICK, RANKED }

sealed interface MatchError {
    /** Texto PT-BR do servidor, já limpo. */
    data class Server(val message: String) : MatchError
    data object ConnectionLost : MatchError
    data object QueueTimeout : MatchError
}

data class MatchState(
    val connection: ConnectionStatus = ConnectionStatus.CONNECTING,
    val phase: MatchPhase = MatchPhase.IDLE,
    val mySymbol: Player? = null,
    val opponentName: String = "",
    /** Nível da CPU, quando o adversário é ela (partida de classificação). */
    val opponentBot: Difficulty? = null,
    /** Partida de classificação em jogo, se for uma. */
    val placement: PlacementGame? = null,
    val game: GameState = createInitialState(),
    val roomCode: String = "",
    val queuePosition: Int = 1,
    val rematch: RematchState = RematchState.IDLE,
    val opponentLeft: OpponentLeft? = null,
    val eloChange: EloChange? = null,
    val error: MatchError? = null,
) {
    val isMyTurn: Boolean get() = phase == MatchPhase.PLAYING && mySymbol == game.currentPlayer
    val inMatch: Boolean get() = phase == MatchPhase.PLAYING || phase == MatchPhase.ENDED
}

private const val ERROR_VISIBLE_MS = 5_000L
private const val WAKING_AFTER_MS = 5_000L
private const val BACKGROUND_GRACE_MS = 60_000L

/**
 * Máquina de estados das partidas online, mesma de client/src/hooks/useMatchSocket.ts.
 * Todo evento passa pelos parsers (Payloads.kt) e roda serializado em [scope]; payload inválido é descartado.
 */
class MatchController(private val transport: MatchTransport, private val scope: CoroutineScope) {
    private val _state = MutableStateFlow(MatchState())
    val state: StateFlow<MatchState> = _state.asStateFlow()

    private var errorJob: Job? = null
    private var wakingJob: Job? = null
    private var backgroundJob: Job? = null
    private var inBackground = false

    init {
        transport.setListener { event, arg -> scope.launch { onEvent(event, arg) } }
    }

    fun start() = connectNow()

    /** "Tentar de novo": reabre a conexão do zero. */
    fun retry() {
        transport.disconnect()
        connectNow()
    }

    fun dispose() {
        errorJob?.cancel()
        wakingJob?.cancel()
        backgroundJob?.cancel()
        transport.disconnect()
    }

    private fun connectNow() {
        _state.update { it.copy(connection = ConnectionStatus.CONNECTING) }
        startWakingTimer()
        transport.connect()
    }

    private fun startWakingTimer() {
        wakingJob?.cancel()
        wakingJob = scope.launch {
            delay(WAKING_AFTER_MS)
            _state.update { if (it.connection == ConnectionStatus.CONNECTING) it.copy(connection = ConnectionStatus.WAKING) else it }
        }
    }

    private fun showError(error: MatchError) {
        _state.update { it.copy(error = error) }
        errorJob?.cancel()
        // Em segundo plano ninguém vê o aviso: os 5 s só começam a contar quando o app volta.
        if (!inBackground) scheduleErrorClear()
    }

    private fun scheduleErrorClear() {
        errorJob?.cancel()
        errorJob = scope.launch {
            delay(ERROR_VISIBLE_MS)
            _state.update { it.copy(error = null) }
        }
    }

    private fun clearError() {
        errorJob?.cancel()
        _state.update { it.copy(error = null) }
    }

    private fun MatchState.reset() = copy(
        phase = MatchPhase.IDLE,
        mySymbol = null,
        opponentName = "",
        opponentBot = null,
        placement = null,
        game = createInitialState(),
        roomCode = "",
        rematch = RematchState.IDLE,
        opponentLeft = null,
        eloChange = null,
    )

    private fun discard(event: String) = AppLog.w("Payload inválido descartado: $event")

    private fun onEvent(event: String, arg: Any?) {
        val phase = _state.value.phase
        when (event) {
            "connect" -> {
                wakingJob?.cancel()
                _state.update { it.copy(connection = ConnectionStatus.CONNECTED) }
            }
            "connect_error" -> AppLog.d("connect_error")
            "disconnect" -> {
                val reason = arg as? String
                if (reason == "io client disconnect") return
                AppLog.d("disconnect: $reason")
                // O servidor descarta sala e fila do socket que caiu: não há o que retomar.
                val lost = phase != MatchPhase.IDLE
                _state.update { (if (lost) it.reset() else it).copy(connection = ConnectionStatus.CONNECTING) }
                if (lost) showError(MatchError.ConnectionLost)
                startWakingTimer()
                // Desconexão pelo servidor não reconecta sozinha no socket.io.
                if (reason == "io server disconnect") transport.connect()
            }
            "room_created" -> {
                if (!isValidRoomCode(arg)) return discard(event)
                if (phase == MatchPhase.IDLE) _state.update { it.copy(roomCode = arg as String, phase = MatchPhase.WAITING) }
            }
            "queue_joined" -> {
                val position = parseQueuePosition(arg) ?: return discard(event)
                if (phase == MatchPhase.SEARCHING) _state.update { it.copy(queuePosition = position) }
            }
            "queue_timeout" -> if (phase == MatchPhase.SEARCHING) {
                _state.update { it.copy(phase = MatchPhase.IDLE) }
                showError(MatchError.QueueTimeout)
            }
            "queue_left" -> if (phase == MatchPhase.SEARCHING) _state.update { it.copy(phase = MatchPhase.IDLE) }
            "game_start" -> {
                val start = parseGameStart(arg) ?: return discard(event)
                _state.update {
                    it.copy(
                        mySymbol = start.symbol,
                        opponentName = start.opponentName,
                        opponentBot = start.opponentBot,
                        placement = start.placement,
                        game = createInitialState(),
                        rematch = RematchState.IDLE,
                        opponentLeft = null,
                        eloChange = null,
                        phase = MatchPhase.PLAYING,
                    )
                }
            }
            "game_update" -> {
                val game = parseGameState(arg) ?: return discard(event)
                if (!_state.value.inMatch) return
                _state.update { it.copy(game = game, phase = if (game.winner != null) MatchPhase.ENDED else it.phase) }
            }
            "elo_update" -> {
                val elo = parseEloChange(arg) ?: return discard(event)
                if (_state.value.inMatch) _state.update { it.copy(eloChange = elo) }
            }
            "opponent_left" -> {
                val left = parseOpponentLeft(arg) ?: return discard(event)
                if (phase == MatchPhase.IDLE || phase == MatchPhase.SEARCHING) return
                _state.update {
                    it.copy(
                        game = if (left.winner != null) it.game.copy(winner = left.winner, fadingCell = null) else it.game,
                        opponentLeft = if (left.winner != null) OpponentLeft.ABANDONED else OpponentLeft.LEFT,
                        rematch = RematchState.IDLE,
                        phase = MatchPhase.ENDED,
                    )
                }
            }
            "rematch_requested" -> if (phase == MatchPhase.ENDED) _state.update { it.copy(rematch = RematchState.OPPONENT_WANTS) }
            "rematch_expired" -> if (phase == MatchPhase.ENDED) _state.update { it.copy(rematch = RematchState.IDLE) }
            "error" -> {
                val message = serverMessage(arg) ?: return discard(event)
                if (phase == MatchPhase.SEARCHING) _state.update { it.copy(phase = MatchPhase.IDLE) }
                showError(MatchError.Server(message))
            }
        }
    }

    fun createRoom(name: String, symbol: Player) {
        clearError()
        transport.emit("create_room", mapOf("name" to name, "symbol" to symbol.name))
    }

    /** false = código inválido (nada é emitido). */
    fun joinRoom(code: String, name: String): Boolean {
        val valid = normalizeRoomCode(code) ?: return false
        clearError()
        transport.emit("join_room", mapOf("code" to valid, "name" to name))
        return true
    }

    fun search(kind: QueueKind, name: String, symbol: Player, playerId: String? = null) {
        val payload = mutableMapOf<String, Any>("name" to name, "symbol" to symbol.name)
        if (kind == QueueKind.RANKED) {
            if (playerId == null || !isValidPlayerId(playerId)) return
            payload["playerId"] = playerId
        }
        clearError()
        _state.update { it.copy(queuePosition = 1, phase = MatchPhase.SEARCHING) }
        transport.emit(if (kind == QueueKind.RANKED) "join_ranked_queue" else "join_queue", payload)
    }

    fun cancelSearch() {
        transport.emit("leave_queue")
        _state.update { it.copy(phase = MatchPhase.IDLE) }
    }

    fun move(index: Int) {
        if (_state.value.isMyTurn && index in 0..8) transport.emit("make_move", index)
    }

    fun requestRematch() {
        transport.emit("request_rematch")
        _state.update { it.copy(rematch = RematchState.WAITING) }
    }

    /** Sai da sala (ou da sala de espera) e volta ao início. No meio da partida, o adversário vence. */
    fun leave() {
        transport.emit("leave_room")
        _state.update { it.reset() }
    }

    /** Decisão 11: em segundo plano o socket fica vivo por 60 s; depois, abandona. */
    fun onBackground() {
        inBackground = true
        errorJob?.cancel()
        if (_state.value.phase == MatchPhase.IDLE) return
        backgroundJob?.cancel()
        backgroundJob = scope.launch {
            delay(BACKGROUND_GRACE_MS)
            when (_state.value.phase) {
                MatchPhase.IDLE -> Unit
                MatchPhase.SEARCHING -> cancelSearch()
                else -> leave()
            }
        }
    }

    fun onForeground() {
        inBackground = false
        backgroundJob?.cancel()
        if (_state.value.error != null) scheduleErrorClear()
    }
}
