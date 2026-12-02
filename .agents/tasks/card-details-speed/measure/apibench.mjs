// usage: node apibench.mjs <baseUrl> <label> <deck|collection> <runs>
// Times the single request the card details window makes, signed in with session.json, read-only GETs only.
// deck: Sol Ring in Rocco's Secret Sauce (deck 790915275, slot 56460). collection: Sol Ring (oracle 6ad8011d-...).
// Writes results/<label>-<ctx>-api.json with epoch start/end per run so analyse-api.mjs can join the server fetch log.
import fs from 'fs'
const [base, label, ctxName, runsArg] = process.argv.slice(2)
const runs = +runsArg || 6
const sess = JSON.parse(fs.readFileSync(process.env.KIT + '/session.json'))
const cookie = sess.cookies.map((c) => `${c.name}=${c.value}`).join('; ')
const path = ctxName === 'deck' ? '/api/decks/790915275/cards/56460/details' : '/api/collection/instances/6ad8011d-3471-4369-9d68-b264cc027487/details'
const out = []
for (let i = 0; i < runs; i++) {
  const s = Date.now(), t = performance.now()
  const r = await fetch(base + path, { headers: { cookie } })
  const ttfb = performance.now() - t
  const body = await r.text()
  out.push({ run: i + 1, status: r.status, ttfb: Math.round(ttfb), ms: Math.round(performance.now() - t), bytes: body.length, s, e: Date.now() })
  console.log(label, ctxName, i === 0 ? 'cold ' : 'warm ', r.status, Math.round(performance.now() - t), 'ms', body.length, 'bytes')
  await new Promise((res) => setTimeout(res, 300))
}
fs.mkdirSync(process.env.KIT + '/results', { recursive: true })
fs.writeFileSync(`${process.env.KIT}/results/${label}-${ctxName}-api.json`, JSON.stringify({ base, path, out }, null, 1))
