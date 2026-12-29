"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PLAYER_ID_RE = exports.QUEUE_TIMEOUT_MS = void 0;
exports.forgetPlayerInMatches = forgetPlayerInMatches;
exports.registerGameSocket = registerGameSocket;
const gameLogic_1 = require("../utils/gameLogic");
const GameRecord_1 = require("../models/GameRecord");
const Player_1 = require("../models/Player");
const elo_1 = require("../utils/elo");
const sanitizeName_1 = require("../utils/sanitizeName");
const metrics_1 = require("../utils/metrics");
const dailyStats_1 = require("../utils/dailyStats");
const rooms = new Map();
/** Tracks which room a socket currently belongs to */
const socketRoomMap = new Map();
const queues = { quickmatch: [], ranked: [] };
exports.QUEUE_TIMEOUT_MS = 60000;
const REMATCH_TIMEOUT_MS = 30000;
exports.PLAYER_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
/** Per-socket queue timeout handles so the matching side can cancel them */
const queueTimeouts = new Map();
/** ELO writes still running, by playerId, so a data deletion can wait for them. */
const pendingElo = new Map();
let ioRef;
// Clients may send anything (null, a number...); destructuring null would throw outside any try and kill the process.
function asObject(payload) {
    return payload && typeof payload === 'object' ? payload : {};
}
function cleanSymbol(symbol) {
    return symbol === 'O' ? 'O' : 'X';
}
function updateQueueGauges() {
    for (const q of Object.keys(queues)) {
        metrics_1.matchmakingQueueSize.set({ queue: q }, queues[q].length);
    }
}
function trackSearch(queue, outcome) {
    metrics_1.matchmakingSearchesTotal.inc({ queue, outcome });
    (0, dailyStats_1.countDaily)(`mm_${queue}_${outcome}`);
}
function trackRoom(event) {
    metrics_1.onlineRoomsTotal.inc({ event });
    (0, dailyStats_1.countDaily)(event === 'created' ? 'rooms_created' : event === 'joined' ? 'rooms_joined' : `room_join_${event}`);
}
function trackElo(status) {
    metrics_1.eloUpdatesTotal.inc({ status });
    (0, dailyStats_1.countDaily)(`elo_${status}`);
}
function cancelQueueTimeout(socketId) {
    const t = queueTimeouts.get(socketId);
    if (t) {
        clearTimeout(t);
        queueTimeouts.delete(socketId);
    }
}
/** Removes the socket from every queue. Returns the queue it was in, or null. */
function removeFromQueues(socketId) {
    cancelQueueTimeout(socketId);
    let removed = null;
    for (const name of Object.keys(queues)) {
        const idx = queues[name].findIndex((e) => e.socketId === socketId);
        if (idx !== -1) {
            queues[name].splice(idx, 1);
            removed = name;
        }
    }
    updateQueueGauges();
    return removed;
}
function isQueued(socketId) {
    return Object.values(queues).some((q) => q.some((e) => e.socketId === socketId));
}
/** Resolve symbols: respect preference, randomly break tie */
function resolveSymbols(sym1, sym2) {
    if (sym1 !== sym2)
        return [sym1, sym2];
    return Math.random() < 0.5 ? [sym1, sym2 === 'X' ? 'O' : 'X'] : [sym1 === 'X' ? 'O' : 'X', sym2];
}
function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return rooms.has(code) ? generateRoomCode() : code;
}
function createRoom(code, players, mode) {
    const room = {
        code,
        players,
        state: (0, gameLogic_1.createInitialState)(),
        startedAt: Date.now(),
        moves: [],
        rematchVotes: new Set(),
        mode,
    };
    rooms.set(code, room);
    metrics_1.activeGameRooms.inc();
    return room;
}
function cleanRoom(code) {
    const room = rooms.get(code);
    if (!room)
        return;
    clearTimeout(room.rematchTimeout);
    rooms.delete(code);
    metrics_1.activeGameRooms.dec();
}
function emitGameStart(io, room) {
    for (const p of room.players) {
        const opponent = room.players.find((o) => o.socketId !== p.socketId);
        io.to(p.socketId).emit('game_start', { symbol: p.symbol, opponentName: opponent?.name });
    }
    io.to(room.code).emit('game_update', room.state);
}
function recordFinishedGame(io, room, winner, abandoned) {
    const { mode } = room;
    const durationSeconds = Math.round((Date.now() - room.startedAt) / 1000);
    metrics_1.gamesWonTotal.inc({ mode, winner });
    if (abandoned) {
        metrics_1.gamesAbandonedTotal.inc({ mode });
    }
    else {
        metrics_1.gameDurationSeconds.observe({ mode }, durationSeconds);
        metrics_1.gameMoves.observe({ mode }, room.moves.length);
    }
    GameRecord_1.GameRecord.create({
        mode,
        winner,
        moves: room.moves,
        durationSeconds,
        abandoned,
    }).catch(console.error);
    if (mode === 'ranked') {
        const ids = room.players.flatMap((p) => (p.playerId ? [p.playerId] : []));
        const update = updateRankedElo(io, room, winner).catch((err) => {
            trackElo('failed');
            console.error(err);
        });
        for (const id of ids)
            pendingElo.set(id, update);
        void update.then(() => { for (const id of ids)
            if (pendingElo.get(id) === update)
                pendingElo.delete(id); });
    }
}
/**
 * A socket leaves its room (explicitly or by disconnecting). If a game was
 * still running, the remaining player wins by abandonment. The room is always
 * closed and both players are detached from it so they can queue again.
 */
function handleLeaveRoom(io, socket, code) {
    socket.leave(code);
    socketRoomMap.delete(socket.id);
    const room = rooms.get(code);
    if (!room)
        return;
    const remaining = room.players.find((p) => p.socketId !== socket.id);
    const gameInProgress = room.players.length === 2 && room.state.winner === null;
    const winner = gameInProgress && remaining ? remaining.symbol : null;
    if (remaining) {
        io.to(remaining.socketId).emit('opponent_left', { winner });
        io.sockets.sockets.get(remaining.socketId)?.leave(code);
        socketRoomMap.delete(remaining.socketId);
    }
    if (winner)
        recordFinishedGame(io, room, winner, true);
    cleanRoom(code);
}
async function updateRankedElo(io, room, winnerSymbol) {
    const winnerPlayer = room.players.find((p) => p.symbol === winnerSymbol);
    const loserPlayer = room.players.find((p) => p.symbol !== winnerSymbol);
    // Copied now: forgetPlayerInMatches may clear room.players[].playerId mid-update, and a filter
    // { playerId: undefined } would match any player.
    const winnerId = winnerPlayer?.playerId;
    const loserId = loserPlayer?.playerId;
    if (!winnerPlayer || !loserPlayer || !winnerId || !loserId) {
        trackElo('skipped');
        return;
    }
    // Players are created on their first ranked result (and their name refreshed).
    const ensure = (playerId, name) => Player_1.Player.findOneAndUpdate({ playerId }, { $set: { name } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    const [winnerDoc, loserDoc] = await Promise.all([ensure(winnerId, winnerPlayer.name), ensure(loserId, loserPlayer.name)]);
    const { winner: newWinnerElo, loser: newLoserElo } = (0, elo_1.calcElo)(winnerDoc.elo, loserDoc.elo);
    await Promise.all([
        Player_1.Player.updateOne({ playerId: winnerId }, { $set: { elo: newWinnerElo }, $inc: { rankedWins: 1 } }),
        Player_1.Player.updateOne({ playerId: loserId }, { $set: { elo: newLoserElo }, $inc: { rankedLosses: 1 } }),
    ]);
    trackElo('applied');
    io.to(winnerPlayer.socketId).emit('elo_update', { newElo: newWinnerElo, delta: newWinnerElo - winnerDoc.elo });
    io.to(loserPlayer.socketId).emit('elo_update', { newElo: newLoserElo, delta: newLoserElo - loserDoc.elo });
}
function createMatchedRoom(io, opponent, joiner, mode) {
    const [symOpponent, symJoiner] = resolveSymbols(opponent.preferredSymbol, joiner.preferredSymbol);
    const code = generateRoomCode();
    const room = createRoom(code, [
        { socketId: opponent.socketId, symbol: symOpponent, name: opponent.name, playerId: opponent.playerId },
        { socketId: joiner.socketId, symbol: symJoiner, name: joiner.name, playerId: joiner.playerId },
    ], mode);
    for (const p of room.players) {
        io.sockets.sockets.get(p.socketId)?.join(code);
        socketRoomMap.set(p.socketId, code);
    }
    metrics_1.gamesStartedTotal.inc({ mode });
    emitGameStart(io, room);
}
function joinQueue(socket, io, queueName, entry) {
    if (socketRoomMap.has(socket.id)) {
        socket.emit('error', 'Você já está em uma partida.');
        return;
    }
    if (isQueued(socket.id))
        return;
    const queue = queues[queueName];
    // Never match a socket with itself, and never match the same ranked player
    // (e.g. two tabs) against themselves — that would let someone farm ELO.
    const idx = queue.findIndex((e) => e.socketId !== socket.id && !(queueName === 'ranked' && e.playerId === entry.playerId));
    if (idx !== -1) {
        const [opponent] = queue.splice(idx, 1);
        cancelQueueTimeout(opponent.socketId);
        const waited = (Date.now() - opponent.joinedAt) / 1000;
        metrics_1.matchmakingWaitSeconds.observe({ queue: queueName }, waited);
        (0, dailyStats_1.countDaily)(`mm_${queueName}_wait_sum`, Math.round(waited * 10) / 10);
        (0, dailyStats_1.countDaily)(`mm_${queueName}_wait_count`);
        trackSearch(queueName, 'matched');
        trackSearch(queueName, 'instant');
        updateQueueGauges();
        createMatchedRoom(io, opponent, entry, queueName);
        return;
    }
    queue.push(entry);
    updateQueueGauges();
    socket.emit('queue_joined', { position: queue.length });
    const timeout = setTimeout(() => {
        queueTimeouts.delete(socket.id);
        if (removeFromQueues(socket.id)) {
            trackSearch(queueName, 'timeout');
            socket.emit('queue_timeout');
        }
    }, exports.QUEUE_TIMEOUT_MS);
    queueTimeouts.set(socket.id, timeout);
}
const RATE_WINDOW_MS = 5000;
const RATE_MAX_EVENTS = 20;
const RATE_MAX_STRIKES = 3;
/** Per-socket event limit: over the limit the event is dropped and the client warned; persistent abuse disconnects. */
function limitEvents(socket) {
    let windowStart = Date.now();
    let count = 0;
    // shortcut: strikes never decay during a connection; add decay if legit players ever get disconnected.
    let strikes = 0;
    socket.use((_packet, next) => {
        const now = Date.now();
        if (now - windowStart >= RATE_WINDOW_MS) {
            windowStart = now;
            count = 0;
        }
        if (++count <= RATE_MAX_EVENTS) {
            next();
            return;
        }
        if (count > RATE_MAX_EVENTS + 1)
            return; // already warned in this window
        socket.emit('error', 'Muitas ações. Aguarde um instante.');
        if (++strikes >= RATE_MAX_STRIKES)
            socket.disconnect(true);
    });
}
/**
 * Data deletion (C5): takes `playerId` out of the queues (the socket is told with `queue_left`) and out of
 * running rooms, so their ranked result is skipped for both players and never upserts the Player again.
 * Resolves after any ELO write already in flight for that id, so the caller's delete lands last.
 */
async function forgetPlayerInMatches(playerId) {
    for (const queue of Object.values(queues)) {
        for (const entry of queue.filter((e) => e.playerId === playerId)) {
            const q = removeFromQueues(entry.socketId);
            if (q)
                trackSearch(q, 'cancelled');
            ioRef?.to(entry.socketId).emit('queue_left');
        }
    }
    for (const room of rooms.values()) {
        for (const p of room.players)
            if (p.playerId === playerId)
                delete p.playerId;
    }
    await pendingElo.get(playerId);
}
function registerGameSocket(io) {
    ioRef = io;
    io.on('connection', (socket) => {
        limitEvents(socket);
        socket.on('create_room', (payload) => {
            const { name, symbol } = asObject(payload);
            if (socketRoomMap.has(socket.id) || isQueued(socket.id)) {
                socket.emit('error', 'Você já está em uma partida.');
                return;
            }
            const code = generateRoomCode();
            createRoom(code, [{ socketId: socket.id, symbol: cleanSymbol(symbol), name: (0, sanitizeName_1.sanitizeName)(name, 'Jogador 1') }], 'online');
            socket.join(code);
            socketRoomMap.set(socket.id, code);
            trackRoom('created');
            socket.emit('room_created', code);
        });
        socket.on('join_room', (payload) => {
            const { code, name } = asObject(payload);
            const upperCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
            const room = rooms.get(upperCode);
            if (!room || room.mode !== 'online') {
                trackRoom('not_found');
                socket.emit('error', 'Sala não encontrada.');
                return;
            }
            if (room.players.some((p) => p.socketId === socket.id)) {
                socket.emit('error', 'Você já está nesta sala.');
                return;
            }
            if (room.players.length >= 2) {
                trackRoom('full');
                socket.emit('error', 'Sala cheia.');
                return;
            }
            if (socketRoomMap.has(socket.id) || isQueued(socket.id)) {
                socket.emit('error', 'Você já está em uma partida.');
                return;
            }
            const joinerSymbol = room.players[0].symbol === 'X' ? 'O' : 'X';
            room.players.push({ socketId: socket.id, symbol: joinerSymbol, name: (0, sanitizeName_1.sanitizeName)(name, 'Jogador 2') });
            room.startedAt = Date.now();
            socket.join(upperCode);
            socketRoomMap.set(socket.id, upperCode);
            trackRoom('joined');
            metrics_1.gamesStartedTotal.inc({ mode: 'online' });
            emitGameStart(io, room);
        });
        socket.on('make_move', (index) => {
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index > 8) {
                socket.emit('error', 'Movimento inválido.');
                return;
            }
            const currentRoom = socketRoomMap.get(socket.id);
            if (!currentRoom)
                return;
            const room = rooms.get(currentRoom);
            if (!room || room.players.length < 2)
                return;
            const player = room.players.find((p) => p.socketId === socket.id);
            if (!player)
                return;
            if (room.state.currentPlayer !== player.symbol) {
                socket.emit('error', 'Não é sua vez.');
                return;
            }
            const newState = (0, gameLogic_1.applyMove)(room.state, index);
            if (newState === room.state) {
                socket.emit('error', 'Movimento inválido.');
                return;
            }
            room.state = newState;
            room.moves.push(index);
            io.to(currentRoom).emit('game_update', newState);
            if (newState.winner) {
                room.rematchVotes = new Set();
                recordFinishedGame(io, room, newState.winner, false);
            }
        });
        socket.on('request_rematch', () => {
            const currentRoom = socketRoomMap.get(socket.id);
            if (!currentRoom)
                return;
            const room = rooms.get(currentRoom);
            if (!room || !room.state.winner || room.players.length < 2)
                return;
            if (room.rematchVotes.has(socket.id))
                return;
            room.rematchVotes.add(socket.id);
            if (room.rematchVotes.size === 1) {
                socket.to(currentRoom).emit('rematch_requested');
                room.rematchTimeout = setTimeout(() => {
                    if (rooms.has(currentRoom)) {
                        room.rematchVotes.clear();
                        io.to(currentRoom).emit('rematch_expired');
                    }
                }, REMATCH_TIMEOUT_MS);
                return;
            }
            clearTimeout(room.rematchTimeout);
            // Swap symbols so the player who went second now starts (X always moves first).
            for (const p of room.players)
                p.symbol = p.symbol === 'X' ? 'O' : 'X';
            room.state = (0, gameLogic_1.createInitialState)();
            room.moves = [];
            room.startedAt = Date.now();
            room.rematchVotes = new Set();
            metrics_1.rematchesTotal.inc({ mode: room.mode });
            (0, dailyStats_1.countDaily)(`rematches_${room.mode}`);
            metrics_1.gamesStartedTotal.inc({ mode: room.mode });
            emitGameStart(io, room);
        });
        socket.on('join_queue', (payload) => {
            const { name, symbol } = asObject(payload);
            joinQueue(socket, io, 'quickmatch', {
                socketId: socket.id,
                name: (0, sanitizeName_1.sanitizeName)(name, 'Jogador'),
                preferredSymbol: cleanSymbol(symbol),
                joinedAt: Date.now(),
            });
        });
        socket.on('join_ranked_queue', (payload) => {
            const { name, symbol, playerId } = asObject(payload);
            if (typeof playerId !== 'string' || !exports.PLAYER_ID_RE.test(playerId)) {
                socket.emit('error', 'Identificador de jogador inválido. Recarregue a página.');
                return;
            }
            joinQueue(socket, io, 'ranked', {
                socketId: socket.id,
                name: (0, sanitizeName_1.sanitizeName)(name, 'Jogador'),
                preferredSymbol: cleanSymbol(symbol),
                playerId,
                joinedAt: Date.now(),
            });
        });
        socket.on('leave_queue', () => {
            const q = removeFromQueues(socket.id);
            if (!q)
                return;
            trackSearch(q, 'cancelled');
            socket.emit('queue_left');
        });
        socket.on('leave_room', () => {
            const currentRoom = socketRoomMap.get(socket.id);
            if (currentRoom)
                handleLeaveRoom(io, socket, currentRoom);
        });
        socket.on('disconnect', () => {
            const q = removeFromQueues(socket.id);
            if (q)
                trackSearch(q, 'cancelled');
            const currentRoom = socketRoomMap.get(socket.id);
            if (currentRoom)
                handleLeaveRoom(io, socket, currentRoom);
        });
    });
}
//# sourceMappingURL=gameSocket.js.map