import { expect, type Page } from '@playwright/test'

export const PASSWORD = 'correct-horse-9'
export const person = (prefix: string) => {
  const id = Math.random().toString(36).slice(2, 9)
  return { name: `${prefix} ${id}`, email: `${prefix.toLowerCase()}-${id}@example.com` }
}
/** The photo and the map are both there. Checks that they exist before checking for loading texts. */
export async function roundReady(page: Page) {
  await expect(page.locator('.pano canvas').first()).toBeAttached({ timeout: 40_000 })
  await expect(page.locator('.guessmap canvas')).toBeAttached({ timeout: 40_000 })
  await expect(page.getByText('Developing the photo')).toBeHidden({ timeout: 40_000 })
  await expect(page.getByText('Unfolding the map')).toBeHidden({ timeout: 40_000 })
}
/** Waits for the photo, then stamps the map at a spot given as fractions of its size. */
export async function stamp(page: Page, x = 0.55, y = 0.45) {
  await roundReady(page)
  // Moving the mouse there may already open the map, and then the button is gone.
  const opened = page.locator('.mapfold.is-open')
  if (!(await opened.isVisible())) await page.getByRole('button', { name: 'Open the map' }).click({ timeout: 3000 }).catch(() => {})
  await expect(opened).toBeVisible()
  const map = page.locator('.guessmap-canvas')
  await page.waitForTimeout(350) // the unfold animation
  const box = (await map.boundingBox())!
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y)
  await expect(page.locator('.pin-guess')).toBeVisible()
}
export async function playSet(page: Page) {
  for (let card = 1; card <= 5; card++) {
    await expect(page.getByRole('heading', { name: `card ${card} of 5` })).toBeAttached()
    await stamp(page, 0.3 + card * 0.08)
    await page.getByRole('button', { name: 'Stamp it' }).click()
    await expect(page.locator('.reveal')).toBeVisible()
    await page.getByRole('button', { name: card < 5 ? 'Next card' : 'See your five cards' }).click()
  }
  await expect(page.locator('.stack .card')).toHaveCount(5)
}

const MAIL = 'http://127.0.0.1:55324/api/v1'
/** The link in the newest email to an address, from the local Mailpit inbox. */
export async function mailLink(to: string, subject: string): Promise<string> {
  let id = ''
  await expect.poll(async () => {
    const res = await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`)
    const found = (await res.json()) as { messages: { ID: string; To: { Address: string }[] }[] }
    // The search also matches longer addresses that contain this one.
    id = found.messages.find((m) => m.To[0]?.Address === to)?.ID ?? ''
    return id
  }).not.toBe('')
  const mail = (await (await fetch(`${MAIL}/message/${id}`)).json()) as { HTML: string }
  return mail.HTML.match(/href="([^"]+)"/)![1]!.replaceAll('&amp;', '&')
}
export async function signUp(page: Page, who: { name: string; email: string }) {
  await page.goto('#/sign-up')
  await page.getByLabel('Display name').fill(who.name)
  await page.getByLabel('Email').fill(who.email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Open account' }).click()
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible()
  await page.goto(await mailLink(who.email, 'Confirm your address'))
  await expect(page.getByRole('link', { name: who.name })).toBeVisible()
}
