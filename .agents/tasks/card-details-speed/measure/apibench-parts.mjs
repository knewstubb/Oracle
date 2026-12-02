// usage: node apibench-parts.mjs <baseUrl> <label> <deck|collection> <runs>
// AFTER-code version of apibench.mjs: times what the window now does, read-only GETs only.
//  deck:        overview first; then collection + rulings together (as the window does once the Overview is in)
//  collection:  main first; then rulings
// Reports "content" (the first part: what the Overview needs) and "all" (every part in).
import fs from 'fs'
const [base, label, ctxName, runsArg] = process.argv.slice(2)
const runs = +runsArg || 6
const sess = JSON.parse(fs.readFileSync(process.env.KIT + '/session.json'))
const headers = { cookie: sess.cookies.map((c) => `${c.name}=${c.value}`).join('; ') }
const OID = '6ad8011d-3471-4369-9d68-b264cc027487'
const D = '/api/decks/790915275/cards/56460/details'
const C = `/api/collection/instances/${OID}/details`
const get = async (p) => { const r = await fetch(base + p, { headers }); const t = await r.text(); return { status: r.status, bytes: t.length } }
const out = []
for (let i = 0; i < runs; i++) {
  const s = Date.now(), t = performance.now()
  let first, rest
  if (ctxName === 'deck') {
    first = await get(`${D}?part=overview`)
    const tFirst = performance.now() - t
    const t2 = performance.now()
    rest = await Promise.all([get(`${D}?part=collection&oracleId=${OID}`), get(`${D}?part=rulings&oracleId=${OID}`)])
    var contentMs = Math.round(tFirst), allMs = Math.round(performance.now() - t), restMs = Math.round(performance.now() - t2)
  } else {
    first = await get(`${C}?part=main`)
    const tFirst = performance.now() - t
    const t2 = performance.now()
    rest = [await get(`${C}?part=rulings`)]
    var contentMs = Math.round(tFirst), allMs = Math.round(performance.now() - t), restMs = Math.round(performance.now() - t2)
  }
  const statuses = [first, ...rest].map((x) => x.status)
  out.push({ run: i + 1, contentMs, allMs, restMs, statuses, bytes: first.bytes, s, e: Date.now() })
  console.log(label, ctxName, i === 0 ? 'cold ' : 'warm ', 'content', contentMs, 'ms  all parts', allMs, 'ms  statuses', statuses.join(','), 'first-part bytes', first.bytes)
  await new Promise((res) => setTimeout(res, 300))
}
fs.writeFileSync(`${process.env.KIT}/results/${label}-${ctxName}-api.json`, JSON.stringify({ base, out }, null, 1))
