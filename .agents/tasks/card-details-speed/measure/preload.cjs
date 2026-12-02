// Loaded with NODE_OPTIONS="--require .../preload.cjs". Logs every outgoing fetch (Supabase REST/auth etc.) as a JSON line
// {s: start epoch ms, e: end epoch ms, ms, method, host, path, q: query string, status} to $QLOG. Does not change behaviour.
const fs = require('fs')
const out = process.env.QLOG
if (out) {
  const orig = globalThis.fetch
  globalThis.fetch = async function (input, init) {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input))
    const method = init?.method ?? input?.method ?? 'GET'
    const s = Date.now(); const t0 = performance.now()
    let status = 'err'
    try { const r = await orig.call(this, input, init); status = r.status; return r } finally {
      const ms = +(performance.now() - t0).toFixed(1)
      fs.appendFileSync(out, JSON.stringify({ s, e: Date.now(), ms, method, host: url.host, path: url.pathname, q: url.search.slice(0, 160), status, pid: process.pid }) + '\n')
    }
  }
}
