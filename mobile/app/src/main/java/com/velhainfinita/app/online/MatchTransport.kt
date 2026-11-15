package com.velhainfinita.app.online

import io.socket.client.IO
import io.socket.client.Socket
import io.socket.engineio.client.transports.Polling
import io.socket.engineio.client.transports.WebSocket
import org.json.JSONObject

/** Fronteira de I/O da partida online: o socket real no app, um falso nos testes. */
interface MatchTransport {
    /** Recebe (evento, 1º argumento cru). Pode ser chamado em qualquer thread. */
    fun setListener(listener: (event: String, arg: Any?) -> Unit)
    fun connect()
    fun disconnect()

    /** [payload]: null, Int ou Map (vira JSONObject). */
    fun emit(event: String, payload: Any? = null)
}

private val SERVER_EVENTS = listOf(
    Socket.EVENT_CONNECT, Socket.EVENT_CONNECT_ERROR, Socket.EVENT_DISCONNECT,
    "room_created", "queue_joined", "queue_timeout", "queue_left", "game_start", "game_update",
    "opponent_left", "rematch_requested", "rematch_expired", "elo_update", "error",
)

/** socket.io-client 2.x. Websocket com fallback para polling, reconexão automática da própria lib. */
class SocketIoTransport(serverUrl: String) : MatchTransport {
    private val socket: Socket = IO.socket(
        serverUrl,
        IO.Options.builder().setTransports(arrayOf(WebSocket.NAME, Polling.NAME)).build(),
    )

    override fun setListener(listener: (event: String, arg: Any?) -> Unit) {
        for (event in SERVER_EVENTS) socket.on(event) { args -> listener(event, args.firstOrNull()) }
    }

    override fun connect() {
        socket.connect()
    }

    override fun disconnect() {
        socket.disconnect()
    }

    override fun emit(event: String, payload: Any?) {
        when (payload) {
            null -> socket.emit(event)
            is Map<*, *> -> socket.emit(event, JSONObject(payload))
            else -> socket.emit(event, payload)
        }
    }
}
