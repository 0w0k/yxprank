// Run after build.ps1. The bridge may return a valid reply even when React unmounts the panel.
const assert = require('node:assert/strict')
const path = require('node:path')
const test = require('node:test')
const { chromium } = require('playwright')

const root = path.resolve(process.argv[2] ?? path.join(__dirname, '../out/data/page'))

test('keep round events mounted when Wu Ce closes the first strategy panel', async (t) => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 408, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('https://rank.localhost/**', (route) => {
    const filename = decodeURIComponent(new URL(route.request().url()).pathname)
    return route.fulfill({ path: path.join(root, filename) })
  })
  await page.addInitScript(() => {
    // Cover WebViews that return a promise even when running with an older Chromium.
    window.scrollTo = () => Promise.resolve()
    window.chrome.webview = {
      addEventListener: (_, listener) => { window.receive = listener },
      postMessage: (message) => { window.reply = message },
    }
  })
  await page.goto('https://rank.localhost/index.html', { waitUntil: 'domcontentloaded' })

  async function send(state) {
    const key = JSON.stringify(state)
    await page.evaluate((data) => window.receive({ data }), { ...state, key })
    await page.waitForFunction((key) => window.reply?.key === key, key)
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.deepEqual(errors, [])
    assert.ok(await page.locator('.live .round-events').isVisible())
  }

  const start = { hero: 2000005, round: 1, career: 0, strategies: [], panel: 'strategy', options: [31021, 25] }
  const chosen = { ...start, strategies: [31021], panel: '', options: [] }
  for (const extras of [{}, { realm: 0, cards: [] }]) {
    await send({ ...start, ...extras })
    assert.ok(await page.locator('.priorities').isVisible())
    await send({ ...chosen, ...extras })
    assert.equal(await page.locator('.priorities').count(), 0)
    assert.match(await page.locator('header').innerText(), /六爻八卦术/)
    await send({ ...chosen, ...extras, panel: 'career', options: [1, 4] })
    await send({ ...chosen, ...extras, round: 2, career: 4 })
    assert.match(await page.locator('header').innerText(), /第 2 轮/)
  }

  const match = {
    ...chosen, level: 1, career: 4, strategies: [31021, 15021],
    exchangesUsed: 0, exchangesLeft: 3, cards: [22, 4000001, 4000002, 4000003, 4000004, 4000061],
    hand: [4000001, 4000002, 4000003, 4000004, 4000061],
  }
  const guide = page.locator('.round-guide')
  await send(match)
  assert.match(await page.locator('header').innerText(), /六爻八卦术 或 静心悟道/)
  const plan = await page.evaluate(() => window.reply)
  assert.ok(plan.peak > 1)
  assert.match(await guide.innerText(), /还有 .* 轮/)
  assert.match(await guide.innerText(), /建议留牌/)
  assert.match(await guide.innerText(), /低分可换/)
  await send({ ...match, exchangesUsed: 1 })
  assert.equal(await page.evaluate(() => window.reply.remaining), plan.remaining - 1)
  await send({ ...match, round: plan.peak })
  assert.match(await guide.innerText(), /就在本轮/)
  await send({ ...match, round: plan.peak + 1 })
  assert.match(await guide.innerText(), /已过 1 轮/)
  await send({ ...match, level: 5, round: 12 })
  assert.doesNotMatch(await guide.innerText(), /最常突破/)
  const late = { ...chosen, level: 5, round: 14, strategies: [], cards: [4000010, 4000045], hand: [4000010] }
  await send(late)
  await page.locator('.card-scores summary').click()
  const stats = await page.locator('.card-scores').innerText()
  assert.match(stats, /上阵分/)
  assert.match(stats, /同境界/)
  assert.match(stats, /上阵 \d+ · 仍有 \d+ · 曾有 \d+/)
  const cards = await page.evaluate(() => window.reply.cards)
  assert.ok(+cards[0].score < +cards[1].score && cards[0].swap)
  assert.ok(!cards[0].keep)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
})
