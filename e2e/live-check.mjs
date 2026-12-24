// Plays one practice set against a running site and saves screenshots: node e2e/live-check.mjs URL [name]
import { chromium } from '@playwright/test'
const [url = 'https://straypost.github.io/', name = 'live'] = process.argv.slice(2)
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1200, height: 720 } })
p.setDefaultTimeout(45000)
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)))
p.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 200)))
await p.goto(url)
await p.getByText(/Next post in/).waitFor()
await p.getByRole('button', { name: 'Grab five cards' }).click()
for (let i = 1; i <= 5; i++) {
  const t = Date.now()
  await p.locator('.pano canvas').first().waitFor()
  await p.locator('.guessmap canvas').waitFor()
  await p.getByText('Developing the photo').waitFor({ state: 'hidden' })
  const took = Date.now() - t
  await p.waitForTimeout(2500)
  await p.screenshot({ path: `screenshots/${name}-${i}.png` })
  const credit = (await p.locator('.pano-credit').innerText()).replace(/\s+/g, ' ')
  if (!(await p.locator('.mapfold.is-open').isVisible())) await p.getByRole('button', { name: 'Open the map' }).click({ timeout: 3000 }).catch(() => {})
  await p.waitForTimeout(500)
  const m = await p.locator('.guessmap-canvas').boundingBox()
  await p.mouse.click(m.x + m.width * 0.5, m.y + m.height * 0.45)
  await p.getByRole('button', { name: 'Stamp it' }).click()
  await p.locator('.reveal h2').waitFor()
  console.log(i, `${took} ms`, credit, '|', (await p.locator('.reveal').innerText()).replace(/\s+/g, ' ').slice(0, 110))
  if (i === 1) { await p.waitForTimeout(2000); await p.screenshot({ path: `screenshots/${name}-reveal.png` }) }
  await p.locator('.reveal .btn').click()
}
await p.locator('.stack .card').nth(4).waitFor()
console.log('finished', p.url().replace(/play\/.*/, 'play/...'))
await b.close()
