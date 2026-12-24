import { expect, test } from '@playwright/test'
import { stamp, playSet } from './helpers.ts'

test('a guest plays a full practice set', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('')
  await page.getByRole('button', { name: 'Grab five cards' }).click()
  await playSet(page)
  const total = (await page.getByRole('heading', { level: 1 }).innerText()).split(' ')[0]!
  await page.getByRole('button', { name: 'Copy result' }).click()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain(`${total} of 5,000`)
  for (const country of await page.locator('.stack h2').allInnerTexts()) expect(text).not.toContain(country)
  await page.reload()
  await expect(page.locator('.stack .card')).toHaveCount(5)
})

test('clues cost points, a refresh keeps the round, and a guess cannot be repeated', async ({ page }) => {
  await page.goto('')
  await page.getByRole('button', { name: 'Grab five cards' }).click()
  await page.getByRole('button', { name: /Unsmudge continent/ }).click()
  await page.getByRole('button', { name: /Unsmudge first letter/ }).click()
  await expect(page.getByText(/Country starts with/)).toBeVisible()
  await expect(page.getByRole('button', { name: /No clues left/ })).toBeDisabled()
  await page.reload()
  await expect(page.getByText(/Country starts with/)).toBeVisible()
  await stamp(page)
  let body: Record<string, unknown> = {}
  page.on('request', (r) => { if (r.postData()?.includes('"guess"')) body = r.postDataJSON() })
  await page.getByRole('button', { name: 'Stamp it' }).click()
  await expect(page.locator('.reveal')).toContainText('−40%')
  // The browser sends a place, never a score, and the server refuses a second try.
  expect(Object.keys(body).sort()).toEqual(['action', 'gameId', 'guestKey', 'imageId', 'lat', 'lng', 'position'])
  const again = await page.request.post('http://127.0.0.1:55321/functions/v1/game', { data: { ...body, lat: 1, score: 1000 } })
  expect(again.status()).toBe(409)
})

test('the whole round works from the keyboard', async ({ page }) => {
  await page.goto('')
  await page.getByRole('button', { name: 'Grab five cards' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Developing the photo')).toBeHidden({ timeout: 40_000 })
  await expect(page.getByText('Unfolding the map')).toBeHidden({ timeout: 40_000 })
  await page.getByRole('button', { name: 'Open the map' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.guessmap canvas')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(500)
  await page.keyboard.press('Enter')
  await expect(page.locator('.pin-guess')).toBeVisible()
  await page.getByRole('button', { name: 'Stamp it' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Next card' })).toBeFocused()
})

test('during play no link gives the photo away', async ({ page }) => {
  await page.goto('')
  await page.getByRole('button', { name: 'Grab five cards' }).click()
  await expect(page.getByText('Developing the photo')).toBeHidden({ timeout: 40_000 })
  await expect(page.locator('.pano-credit')).toContainText('Photo by')
  await expect(page.locator('a[href*="pKey"]')).toHaveCount(0)
  await stamp(page)
  await page.getByRole('button', { name: 'Stamp it' }).click()
  await expect(page.locator('.reveal a[href*="pKey"]')).toHaveCount(1)
})
