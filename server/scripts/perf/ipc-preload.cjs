// Preloaded into the server under test (perf only): answers memory probes over IPC.
// Run with --expose-gc so the probe can force a full GC before reading the heap.
process.on('message', (msg) => {
  if (!msg || msg.type !== 'mem') return;
  if (msg.gc && global.gc) { global.gc(); global.gc(); }
  process.send({ type: 'mem', id: msg.id, mem: process.memoryUsage() });
});
