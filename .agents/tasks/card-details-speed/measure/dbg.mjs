import { createRequire } from 'module'
import fs from 'fs'
const require = createRequire(process.env.WT + '/package.json')
const { chromium } = require('playwright')
const base = process.env.BASE
const sess = JSON.parse(fs.readFileSync(process.env.KIT + '/session.json'))
const b = await chromium.launch({ executablePath: process.env.CHROME })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.addCookies(sess.cookies.map((c) => ({ ...c, url: base })))
const p = await ctx.newPage()
p.on('response', (r) => { if (r.url().includes('/api/')) console.log(r.status(), r.url().slice(0, 120)) })
await p.goto(base + '/allocation', { waitUntil: 'networkidle' }); console.log(p.url()); await p.screenshot({ path: process.env.KIT + '/dbg.png' }); process.exit(0)
await p.getByRole('listitem').filter({ hasText: 'Sol Ring' }).first().getByText('Sol Ring', { exact: true }).click()
await p.waitForTimeout(8000)
await p.screenshot({ path: process.env.KIT + '/dbg.png' })
await b.close()
