import { createRequire } from 'module'
import fs from 'fs'
const require = createRequire(process.env.WT + '/package.json')
const { chromium } = require('playwright')
const base = process.argv[2]
const sess = JSON.parse(fs.readFileSync(process.env.KIT + '/session.json'))
const b = await chromium.launch({ executablePath: process.env.CHROME })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.addCookies(sess.cookies.map((c) => ({ ...c, url: base })))
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 200)) })
page.on('request', (r) => { if (r.url().includes('/details')) console.log('REQ', r.url().replace(base, '')) })
page.on('response', (r) => { if (r.url().includes('/details')) console.log('RES', r.status(), r.url().replace(base, '')) })
await page.goto(base + '/decks/790915275', { waitUntil: 'networkidle' })
await page.getByRole('listitem').filter({ hasText: 'Sol Ring' }).first().getByText('Sol Ring', { exact: true }).click()
await page.waitForTimeout(6000)
console.log(await page.locator('[role=tab]').allTextContents())
await b.close()
