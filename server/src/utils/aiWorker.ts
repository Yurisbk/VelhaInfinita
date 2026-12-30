import { parentPort } from 'worker_threads';
import { chooseMove, Difficulty } from './aiLogic';
import { GameState } from './gameLogic';

// Worker thread for botMove.ts: a deep minimax here does not stall the sockets on the main thread.
parentPort?.on('message', ({ id, state, difficulty }: { id: number; state: GameState; difficulty: Difficulty }) => {
  parentPort!.postMessage({ id, move: chooseMove(state, difficulty) });
});
