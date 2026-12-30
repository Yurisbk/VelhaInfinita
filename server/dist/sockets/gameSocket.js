"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BOT_ELO = exports.PLAYER_ID_RE = exports.timings = void 0;
exports.botLevelFor = botLevelFor;
exports.forgetPlayerInMatches = forgetPlayerInMatches;
exports.registerGameSocket = registerGameSocket;
const mongoose_1 = __importDefault(require("mongoose"));
const gameLogic_1 = require("../utils/gameLogic");
const botMove_1 = require("../utils/botMove");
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
/** Waits and bot pacing; an object so tests can shorten them. */
exports.timings = {
    /** A search with no opponent ends here (placed ranked players and quick match). */
    queueTimeoutMs: 60000,
    /** A ranked player in placement plays the CPU after this long without an opponent. */
    botFallbackMs: 15000,
    /** The CPU "thinks" for a random time in this range, so its moves do not land instantly. */
    botMoveMinMs: 500,
    botMoveMaxMs: 1200,
};
const REMATCH_TIMEOUT_MS = 30000;
exports.PLAYER_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const BOT_LEVELS = ['easy', 'medium', 'hard', 'insane'];
/** Fixed ratings of the placement CPU; its own rating never changes. */
exports.BOT_ELO = { easy: 800, medium: 1000, hard: 1200, insane: 1400 };
const BOT_NAME = 'CPU';
/** Per-socket queue timeout handles so the matching side can cancel them */
const queueTimeouts = new Map();
/** Sockets whose join_ranked_queue is still reading their record; leave_queue cancels it. */
const pendingRankedJoins = new Set();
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
/** Placement CPU level as a staircase: starts at medium, one level up per win and down per loss. */
function botLevelFor(p) {
    return BOT_LEVELS[Math.max(0, Math.min(BOT_LEVELS.length - 1, 1 + p.wins - p.losses))];
}
/**
 * The player's placement record, read from the database (never trusted from the client).
 * undefined = already placed, or unknown because the database is down: then they queue as usual and never meet a bot.
 */
async function placementOf(playerId) {
    if (mongoose_1.default.connection.readyState !== 1)
        return undefined;
    try {
        const doc = await Player_1.Player.findOne({ playerId }).select('rankedWins rankedLosses').lean();
        const wins = doc?.rankedWins ?? 0;
        const losses = doc?.rankedLosses ?? 0;
        return wins + losses < Player_1.PLACEMENT_GAMES ? { played: wins + losses, wins, losses } : undefined;
    }
    catch (err) {
        console.error(err);
        return undefined;
    }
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
    clearTimeout(room.botTimer);
    rooms.delete(code);
    metrics_1.activeGameRooms.dec();
}
function emitGameStart(io, room) {
    for (const p of room.players) {
        if (p.bot)
            continue;
        const opponent = room.players.find((o) => o !== p);
        io.to(p.socketId).emit('game_start', {
            symbol: p.symbol,
            opponentName: opponent?.name,
            ...(opponent?.bot ? { opponentBot: opponent.bot } : {}),
            ...(p.placement ? { placement: { game: p.placement.played + 1, total: Player_1.PLACEMENT_GAMES } } : {}),
        });
    }
    io.to(room.code).emit('game_update', room.state);
    scheduleBotMove(io, room);
}
/** Applies a move of whoever's turn it is (person or CPU). false = invalid move, nothing changed. */
function playMove(io, room, index) {
    const newState = (0, gameLogic_1.applyMove)(room.state, index);
    if (newState === room.state)
        return false;
    room.state = newState;
    room.moves.push(index);
    io.to(room.code).emit('game_update', newState);
    if (newState.winner) {
        room.rematchVotes = new Set();
        recordFinishedGame(io, room, newState.winner, false);
    }
    else {
        scheduleBotMove(io, room);
    }
    return true;
}
/** If it is the CPU's turn, it moves after a short "thinking" pause (hard/insane compute off the main thread). */
function scheduleBotMove(io, room) {
    const bot = room.players.find((p) => p.bot);
    if (!bot?.bot || room.state.winner || room.state.currentPlayer !== bot.symbol)
        return;
    const state = room.state;
    const { botMoveMinMs: min, botMoveMaxMs: max } = exports.timings;
    const thinking = new Promise((resolve) => {
        room.botTimer = setTimeout(resolve, min + Math.random() * (max - min));
    });
    void Promise.all([(0, botMove_1.botMove)(state, bot.bot), thinking])
        .then(([move]) => {
        // The player may have left (room closed, timer cleared) or the state moved on meanwhile.
        if (rooms.get(room.code) === room && room.state === state)
            playMove(io, room, move);
    })
        .catch(console.error);
}
function recordFinishedGame(io, room, winner, abandoned) {
    const { mode } = room;
    const durationSeconds = Math.round((Date.now() - room.startedAt) / 1000);
    const bot = room.players.find((p) => p.bot)?.bot;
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
        ...(bot ? { vsBot: true, difficulty: bot } : {}),
    }).catch(console.error);
    if (mode === 'ranked') {
        // Moved on now, so a quick rematch already shows the next placement game (the ELO write is async).
        for (const p of room.players) {
            if (!p.placement)
                continue;
            const won = p.symbol === winner;
            const next = { played: p.placement.played + 1, wins: p.placement.wins + (won ? 1 : 0), losses: p.placement.losses + (won ? 0 : 1) };
            p.placement = next.played < Player_1.PLACEMENT_GAMES ? next : undefined;
        }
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
    if (remaining && !remaining.bot) {
        io.to(remaining.socketId).emit('opponent_left', { winner });
        io.sockets.sockets.get(remaining.socketId)?.leave(code);
        socketRoomMap.delete(remaining.socketId);
    }
    if (winner)
        recordFinishedGame(io, room, winner, true);
    cleanRoom(code);
}
const gamesOf = (doc) => doc.rankedWins + doc.rankedLosses;
/**
 * Ranked result. A player in placement (fewer than PLACEMENT_GAMES games before this one) moves with PLACEMENT_K;
 * the CPU has a fixed rating (BOT_ELO) and K 0, so only the person's record changes.
 */
async function updateRankedElo(io, room, winnerSymbol) {
    const winnerPlayer = room.players.find((p) => p.symbol === winnerSymbol);
    const loserPlayer = room.players.find((p) => p.symbol !== winnerSymbol);
    if (!winnerPlayer || !loserPlayer) {
        trackElo('skipped');
        return;
    }
    const humans = [winnerPlayer, loserPlayer].filter((p) => !p.bot);
    // Copied now: forgetPlayerInMatches may clear room.players[].playerId mid-update, and a filter
    // { playerId: undefined } would match any player.
    const ids = humans.map((p) => p.playerId);
    if (ids.some((id) => !id)) {
        trackElo('skipped');
        return;
    }
    // Players are created on their first ranked result (and their name refreshed).
    const docs = await Promise.all(humans.map((p, i) => Player_1.Player.findOneAndUpdate({ playerId: ids[i] }, { $set: { name: p.name } }, { upsert: true, new: true, setDefaultsOnInsert: true })));
    const docOf = (p) => docs[humans.indexOf(p)];
    const rating = (p) => (p.bot ? exports.BOT_ELO[p.bot] : docOf(p).elo);
    const kOf = (p) => (p.bot ? 0 : gamesOf(docOf(p)) < Player_1.PLACEMENT_GAMES ? elo_1.PLACEMENT_K : elo_1.K);
    const next = (0, elo_1.calcElo)(rating(winnerPlayer), rating(loserPlayer), kOf(winnerPlayer), kOf(loserPlayer));
    const newElo = (p) => (p === winnerPlayer ? next.winner : next.loser);
    await Promise.all(humans.map((p, i) => Player_1.Player.updateOne({ playerId: ids[i] }, { $set: { elo: newElo(p) }, $inc: p === winnerPlayer ? { rankedWins: 1 } : { rankedLosses: 1 } })));
    trackElo('applied');
    for (const p of humans) {
        const played = gamesOf(docOf(p)) + 1;
        if (played === Player_1.PLACEMENT_GAMES)
            (0, dailyStats_1.countDaily)('placement_completed');
        io.to(p.socketId).emit('elo_update', {
            newElo: newElo(p),
            delta: newElo(p) - docOf(p).elo,
            ...(played <= Player_1.PLACEMENT_GAMES ? { placement: { played, total: Player_1.PLACEMENT_GAMES } } : {}),
        });
    }
}
function joinRoomSockets(io, room) {
    for (const p of room.players) {
        if (p.bot)
            continue;
        io.sockets.sockets.get(p.socketId)?.join(room.code);
        socketRoomMap.set(p.socketId, room.code);
    }
}
function createMatchedRoom(io, opponent, joiner, mode) {
    const [symOpponent, symJoiner] = resolveSymbols(opponent.preferredSymbol, joiner.preferredSymbol);
    const room = createRoom(generateRoomCode(), [
        { socketId: opponent.socketId, symbol: symOpponent, name: opponent.name, playerId: opponent.playerId, placement: opponent.placement },
        { socketId: joiner.socketId, symbol: symJoiner, name: joiner.name, playerId: joiner.playerId, placement: joiner.placement },
    ], mode);
    joinRoomSockets(io, room);
    metrics_1.gamesStartedTotal.inc({ mode });
    emitGameStart(io, room);
}
/** Nobody showed up for a player in placement: they play the CPU, at the level of their placement so far. */
function createBotRoom(io, entry, placement) {
    const code = generateRoomCode();
    const room = createRoom(code, [
        { socketId: entry.socketId, symbol: entry.preferredSymbol, name: entry.name, playerId: entry.playerId, placement },
        { socketId: `bot:${code}`, symbol: entry.preferredSymbol === 'X' ? 'O' : 'X', name: BOT_NAME, bot: botLevelFor(placement) },
    ], 'ranked');
    joinRoomSockets(io, room);
    metrics_1.gamesStartedTotal.inc({ mode: 'ranked' });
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
    // Only a ranked player in placement ever meets the CPU; everyone else waits for a person until the timeout.
    const { placement } = entry;
    const timeout = setTimeout(() => {
        queueTimeouts.delete(socket.id);
        if (!removeFromQueues(socket.id))
            return;
        if (placement) {
            trackSearch(queueName, 'bot');
            createBotRoom(io, entry, placement);
        }
        else {
            trackSearch(queueName, 'timeout');
            socket.emit('queue_timeout');
        }
    }, placement ? exports.timings.botFallbackMs : exports.timings.queueTimeoutMs);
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
            if (!playMove(io, room, index))
                socket.emit('error', 'Movimento inválido.');
        });
        socket.on('request_rematch', () => {
            const currentRoom = socketRoomMap.get(socket.id);
            if (!currentRoom)
                return;
            const room = rooms.get(currentRoom);
            if (!room || !room.state.winner || room.players.length < 2)
                return;
            // A placement game against the CPU is a single game: the next one goes back to the queue (maybe a person).
            if (room.players.some((p) => p.bot)) {
                socket.emit('rematch_expired');
                return;
            }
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
        socket.on('join_ranked_queue', async (payload) => {
            const { name, symbol, playerId } = asObject(payload);
            if (typeof playerId !== 'string' || !exports.PLAYER_ID_RE.test(playerId)) {
                socket.emit('error', 'Identificador de jogador inválido. Recarregue a página.');
                return;
            }
            if (pendingRankedJoins.has(socket.id))
                return;
            pendingRankedJoins.add(socket.id);
            const placement = await placementOf(playerId);
            // Cancelled (leave_queue) or disconnected while the record was being read.
            if (!pendingRankedJoins.delete(socket.id) || !socket.connected)
                return;
            joinQueue(socket, io, 'ranked', {
                socketId: socket.id,
                name: (0, sanitizeName_1.sanitizeName)(name, 'Jogador'),
                preferredSymbol: cleanSymbol(symbol),
                playerId,
                joinedAt: Date.now(),
                placement,
            });
        });
        socket.on('leave_queue', () => {
            pendingRankedJoins.delete(socket.id);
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
            pendingRankedJoins.delete(socket.id);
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