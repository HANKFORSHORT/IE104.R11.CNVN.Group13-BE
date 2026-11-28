const BASE = process.env.ONLINECOMPILER_URL || 'https://api.onlinecompiler.io';
const KEY = process.env.ONLINECOMPILER_API_KEY;

async function oc(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${KEY}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.detail || `OnlineCompiler HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Judge the supplied test cases through the existing synchronous API.
function runTests({ compiler, code, tests }) {
  return oc('/api/run-tests/', { compiler, code, tests });
}

module.exports = { runTests };
