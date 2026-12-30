"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.botMove = botMove;
const path_1 = __importDefault(require("path"));
const worker_threads_1 = require("worker_threads");
const aiLogic_1 = require("./aiLogic");
/**
 * Moves of the CPU in ranked placement games. Hard and insane run a deep minimax (p95 136 ms and 817 ms measured on
 * 2026-12-29), which would freeze every socket on the event loop, so they run on one worker thread. Easy and medium
 * take under 1 ms and run inline. Without a compiled worker (tsx in dev, ts-jest in tests) every move runs inline.
 */
const WORKER_FILE = path_1.default.join(__dirname, 'aiWorker.js');
const workerAvailable = __filename.endsWith('.js');
let worker = null;
let nextId = 0;
const pending = new Map();
function failAll(err) {
    for (const p of pending.values())
        p.reject(err);
    pending.clear();
}
function getWorker() {
    if (worker)
        return worker;
    const w = new worker_threads_1.Worker(WORKER_FILE);
    w.unref(); // never keeps the process alive on its own
    w.on('message', ({ id, move }) => {
        pending.get(id)?.resolve(move);
        pending.delete(id);
    });
    w.on('error', (err) => {
        console.error('AI worker failed:', err.message);
        if (worker === w)
            worker = null;
        failAll(err);
    });
    w.on('exit', () => {
        if (worker === w)
            worker = null;
        failAll(new Error('AI worker exited'));
    });
    return (worker = w);
}
async function botMove(state, difficulty) {
    if (!workerAvailable || difficulty === 'easy' || difficulty === 'medium')
        return (0, aiLogic_1.chooseMove)(state, difficulty);
    try {
        return await new Promise((resolve, reject) => {
            const id = nextId++;
            pending.set(id, { resolve, reject });
            getWorker().postMessage({ id, state, difficulty });
        });
    }
    catch {
        // Worker down: answering inline (slow) beats a game that never gets its next move.
        return (0, aiLogic_1.chooseMove)(state, difficulty);
    }
}
//# sourceMappingURL=botMove.js.map