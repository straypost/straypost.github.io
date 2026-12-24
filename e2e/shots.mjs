// Takes the screenshots used for visual review: node e2e/shots.mjs [desktop|phone]
import { chromium, devices } from '@playwright/test'
const which = process.argv[2] ?? 'desktop'
const phone = which === 'phone'
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext(phone ? devices['iPhone 13'] && { ...devices['iPhone 13'], defaultBrowserType: undefined } : { viewport: { width: 1360, height: 820 } })
const p = await ctx.newPage()
p.setDefaultTimeout(20000)
p.on('pageerror', (e) => console.log('pageerror', e.stack?.slice(0, 500)))
const shot = (name, full) => p.screenshot({ path: `screenshots/${which}-${name}.png`, fullPage: !!full })
await p.goto('http://localhost:5173/')
await p.getByText(/Next post in/).waitFor()
await p.waitForTimeout(400)
await shot('menu', true)
await p.getByRole('button', { name: 'Grab five cards' }).click()
for (let i = 1; i <= 5; i++) {
  await p.getByText('Unfolding the map').waitFor({ state: 'hidden' })
  await p.getByText('Developing the photo').waitFor({ state: 'hidden' })
  if (i === 1) {
    await p.waitForTimeout(800)
    await shot('round')
    await p.getByRole('button', { name: /Unsmudge continent/ }).click()
    await p.getByRole('button', { name: /Unsmudge first letter/ }).click()
    await p.getByText(/Country starts with/).waitFor()
  }
  await p.getByRole('button', { name: 'Open the map' }).click()
  await p.waitForTimeout(700)
  const box = await p.locator('.guessmap-canvas').boundingBox()
  const at = [box.x + box.width * (0.3 + i * 0.08), box.y + box.height * 0.42]
  await (phone ? p.touchscreen.tap(...at) : p.mouse.click(...at))
  await p.locator('.pin-guess').waitFor()
  if (i === 1) { await p.waitForTimeout(700); await shot('map') }
  await p.getByRole('button', { name: 'Stamp it' }).click()
  await p.locator('.reveal').waitFor()
  if (i === 1) { await p.waitForTimeout(2600); await shot('reveal') }
  await p.locator('.reveal .btn').click()
}
await p.locator('.stack').waitFor()
await p.waitForTimeout(900)
await shot('summary', true)
await p.goto('http://localhost:5173/#/sign-up'); await p.waitForTimeout(300); await shot('sign-up', true)
await b.close()
