// HOVER VARIANT of bench.mjs: hovers the card name for HOVER_MS (default 700) before the click.
// usage: node bench-hover.mjs <baseUrl> <label> <deck|collection> <warmRuns> [cardName]
// Opens a card window in a real headless Chrome and records click -> window visible -> content ready, plus every request
// the page makes after the click. READ ONLY: it only clicks a card name and presses Escape. Results: results/<label>-<ctx>.json
import { createRequire } from 'module'
import fs from 'fs'
const require = createRequire(process.env.WT + '/package.json')
const { chromium } = require('playwright')
const [base, label, ctxName, runsArg, cardArg] = process.argv.slice(2)
const runs = +runsArg || 5, card = cardArg || 'Sol Ring'
const sess = JSON.parse(fs.readFileSync(process.env.KIT + '/session.json'))
const url = ctxName === 'deck' ? '/decks/790915275' : '/allocation'
fs.mkdirSync(process.env.KIT + '/results', { recursive: true })
const b = await chromium.launch({ executablePath: process.env.CHROME })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.addCookies(sess.cookies.map((c) => ({ ...c, url: base })))
const page = await ctx.newPage()
await page.addInitScript(() => {
  window.__m = { click: null, dialog: null, ready: null, counts: null }
  document.addEventListener('click', () => { if (window.__m.click == null) window.__m.click = performance.now() }, true)
  new MutationObserver(() => {
    const m = window.__m
    if (m.click != null && m.dialog == null && document.querySelector('[data-testid="card-details"]')) m.dialog = performance.now()
    if (m.click != null && m.counts == null) { const t = [...document.querySelectorAll('[data-testid="card-details"] [role=tab]')]; if (t.length === 4 && t.every((x, i) => i === 0 || /\d/.test(x.textContent))) m.counts = performance.now() }
    if (m.click != null && m.ready == null && document.querySelector('[data-testid^="card-details-panel-"]') && ![...document.querySelectorAll('[data-testid^="card-details-panel-"] [role="status"]')].some((x) => /^Loading details/.test(x.textContent))) m.ready = performance.now()
  }).observe(document, { childList: true, subtree: true })
})
async function load() {
  const t = Date.now()
  await page.goto(base + url, { waitUntil: 'networkidle', timeout: 180000 })
  return Date.now() - t
}
async function open(kind) {
  await page.evaluate(() => { window.__m = { click: null, dialog: null, ready: null, counts: null } })
  if (ctxName === 'collection') { const box = page.getByLabel('Search cards by name'); await box.fill(card); await page.waitForTimeout(800) }
  const row = ctxName === 'deck' ? page.getByRole('listitem').filter({ hasText: card }).first().getByText(card, { exact: true }) : page.getByRole('button').filter({ hasText: card }).getByText(card, { exact: true }).first()
  await row.waitFor({ timeout: 60000 })
  const epochBefore = Date.now()
  await row.hover(); await page.waitForTimeout(+(process.env.HOVER_MS || 700))
  await page.evaluate(() => { window.__m = { click: null, dialog: null, ready: null, counts: null } })
  await row.click()
  try { await page.waitForFunction(() => window.__m.ready != null, null, { timeout: 60000 }) } catch (e) { await page.screenshot({ path: process.env.KIT + '/fail.png' }); console.log(await page.evaluate(() => JSON.stringify(window.__m))); throw e }
  try { await page.waitForFunction(() => window.__m.counts != null, null, { timeout: 15000 }) } catch (e) {}
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(300)
  const r = await page.evaluate(() => {
    const m = window.__m, o = performance.timeOrigin
    const res = performance.getEntriesByType('resource').filter((e) => e.startTime >= m.click - 1).map((e) => ({
      url: e.name.replace(location.origin, '').slice(0, 110), type: e.initiatorType, start: +(e.startTime - m.click).toFixed(0), ttfb: +(e.responseStart - m.click).toFixed(0), end: +(e.responseEnd - m.click).toFixed(0), dur: +e.duration.toFixed(0), bytes: e.encodedBodySize, epochStart: Math.round(o + e.startTime), epochEnd: Math.round(o + e.responseEnd),
    }))
    return { dialogMs: m.dialog == null ? null : +(m.dialog - m.click).toFixed(0), readyMs: m.ready == null ? null : +(m.ready - m.click).toFixed(0), countsMs: m.counts == null ? null : +(m.counts - m.click).toFixed(0), res }
  })
  return { kind, ...r }
}
const out = { base, label, ctx: ctxName, card, opens: [] }
out.pageLoadMs = await load()
out.opens.push(await open('first-open'))
await page.keyboard.press('Escape'); await page.waitForTimeout(400)
out.opens.push(await open('reopen-same-page'))
for (let i = 0; i < runs; i++) {
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await load()
  out.opens.push(await open('server-warm-fresh-page'))
}
fs.writeFileSync(`${process.env.KIT}/results/${label}-${ctxName}-hover.json`, JSON.stringify(out, null, 1))
for (const o of out.opens) {
  const api = o.res.filter((r) => r.url.startsWith('/api'))
  console.log(label, ctxName, o.kind.padEnd(22), 'window', o.dialogMs, 'ms  content', o.readyMs, 'ms  all tabs filled', o.countsMs, 'ms  api:', api.map((r) => `${r.url.split('?')[0].slice(0, 50)} start+${r.start} end+${r.end}`).join(' | ') || 'none', ' others:', o.res.filter((r) => !r.url.startsWith('/api')).length)
}
await b.close()
