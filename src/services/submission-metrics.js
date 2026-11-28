'use strict';

// OnlineCompiler reports each test's time in seconds and peak memory in KB.
// A missing measurement stays unknown; it must never be interpreted as zero.
function executionMetrics(response) {
  const tests = Array.isArray(response && response.tests) ? response.tests : [];
  function measured(field) {
    if (!tests.length || tests.some((test) => test[field] == null || test[field] === '' ||
      !Number.isFinite(Number(test[field])) || Number(test[field]) < 0)) return null;
    return tests.map((test) => Number(test[field]));
  }
  const times = measured('time');
  const memory = measured('memory');
  const runtimeMs = times ? Math.round(times.reduce((sum, value) => sum + value, 0) * 1000) : null;
  const memoryKb = memory ? Math.max(...memory) : null;
  return {
    runtimeMs: Number.isSafeInteger(runtimeMs) ? runtimeMs : null,
    memoryKb: Number.isSafeInteger(memoryKb) ? memoryKb : null
  };
}

module.exports = { executionMetrics };
