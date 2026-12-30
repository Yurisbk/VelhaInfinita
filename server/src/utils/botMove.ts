import path from 'path';
import { Worker } from 'worker_threads';
import { GameState } from './gameLogic';
import { chooseMove, Difficulty } from './aiLogic';

/**
 * Moves of the CPU in ranked placement games. Hard and insane run a deep minimax (p95 136 ms and 817 ms measured on
 * 2026-12-29), which would freeze every socket on the event loop, so they run on one worker thread. Easy and medium
 * take under 1 ms and run inline. Without a compiled worker (tsx in dev, ts-jest in tests) every move runs inline.
 */
const WORKER_FILE = path.join(__dirname, 'aiWorker.js');
const workerAvailable = __filename.endsWith('.js');

type Pending = { resolve: (move: number) => void; reject: (err: Error) => void };
let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, Pending>();

function failAll(err: Error): void {
  for (const p of pending.values()) p.reject(err);
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(WORKER_FILE);
  w.unref(); // never keeps the process alive on its own
  w.on('message', ({ id, move }: { id: number; move: number }) => {
    pending.get(id)?.resolve(move);
    pending.delete(id);
  });
  w.on('error', (err) => {
    console.error('AI worker failed:', err.message);
    if (worker === w) worker = null;
    failAll(err);
  });
  w.on('exit', () => {
    if (worker === w) worker = null;
    failAll(new Error('AI worker exited'));
  });
  return (worker = w);
}

export async function botMove(state: GameState, difficulty: Difficulty): Promise<number> {
  if (!workerAvailable || difficulty === 'easy' || difficulty === 'medium') return chooseMove(state, difficulty);
  try {
    return await new Promise<number>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      getWorker().postMessage({ id, state, difficulty });
    });
  } catch {
    // Worker down: answering inline (slow) beats a game that never gets its next move.
    return chooseMove(state, difficulty);
  }
}
