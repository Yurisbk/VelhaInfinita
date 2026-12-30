"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const worker_threads_1 = require("worker_threads");
const aiLogic_1 = require("./aiLogic");
// Worker thread for botMove.ts: a deep minimax here does not stall the sockets on the main thread.
worker_threads_1.parentPort?.on('message', ({ id, state, difficulty }) => {
    worker_threads_1.parentPort.postMessage({ id, move: (0, aiLogic_1.chooseMove)(state, difficulty) });
});
//# sourceMappingURL=aiWorker.js.map