import { execSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { stamp } from './helpers.ts'

test('a photo that no longer exists is swapped without a penalty', async ({ page }) => {
  // The secret key of the local stack, read at run time.
  const { SECRET_KEY } = JSON.parse(execSync('npx supabase status -o json 2>/dev/null').toString()) as { SECRET_KEY: string }
  const db = createClient('http://127.0.0.1:55321', SECRET_KEY, { auth: { persistSession: false } })
  await page.goto('')
  await page.getByRole('button', { name: 'Grab five cards' }).click()
  await page.waitForURL(/#\/play\//)
  const game = page.url().split('/').pop()!
  const { data: row } = await db.from('games').select('set_id').eq('id', game).single()
  const { data: gone } = await db.from('locations').insert({
    image_id: `fixture-gone-${game}`, lat: 0, lng: 0, country_code: 'XXX', country: 'Nowhere', continent: 'Europe',
  }).select('id').single()
  await db.from('set_slots').update({ location_id: gone!.id }).eq('set_id', row!.set_id).eq('position', 1)
  await page.reload()
  await expect(page.getByText(/we swapped in another. No points lost/)).toBeVisible()
  await stamp(page)
  await page.getByRole('button', { name: 'Stamp it' }).click()
  await expect(page.locator('.reveal h2')).not.toHaveText('Nowhere')
  const { data: marked } = await db.from('locations').select('broken_at').eq('id', gone!.id).single()
  expect(marked!.broken_at).not.toBeNull()
})

test('losing the connection keeps the stamp, and the guess goes through later', async ({ page, context }) => {
  await page.goto('')
  await page.getByRole('button', { name: 'Grab five cards' }).click()
  await stamp(page)
  await context.setOffline(true)
  await expect(page.getByText(/You are offline/)).toBeVisible()
  await page.getByRole('button', { name: 'Stamp it' }).click()
  await expect(page.getByText(/Your stamp is still in place/)).toBeVisible()
  await expect(page.locator('.pin-guess')).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Stamp it' }).click()
  await expect(page.locator('.reveal')).toBeVisible()
})

test('unknown pages, games and chains explain themselves', async ({ page }) => {
  await page.goto('#/nowhere')
  await expect(page.getByRole('heading', { name: 'No such address' })).toBeVisible()
  await page.goto('#/play/00000000-0000-0000-0000-000000000000')
  await expect(page.getByRole('heading', { name: 'Nothing at this address' })).toBeVisible()
  await page.goto('#/chain/abcdefghjk')
  await expect(page.getByRole('heading', { name: 'Nothing at this address' })).toBeVisible()
  await page.goto('?token_hash=expired&type=email')
  await expect(page.getByText(/expired or was already used/)).toBeVisible()
  expect(page.url()).not.toContain('token_hash')
})

test('a sign-up that fails on the server does not blame the connection', async ({ page, context }) => {
  await page.route('**/auth/v1/signup*', (route) => route.fulfill({ status: 500, json: { code: 'unexpected_failure', message: 'Error sending confirmation email' } }))
  await page.goto('#/sign-up')
  await page.getByLabel('Display name').fill('Someone')
  await page.getByLabel('Email').fill('someone@example.com')
  await page.getByLabel('Password').fill('correct-horse-9')
  await page.getByRole('button', { name: 'Open account' }).click()
  await expect(page.getByText(/went wrong on our side/)).toBeVisible()
  await page.unroute('**/auth/v1/signup*')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Open account' }).click()
  await expect(page.getByText('No connection. Check it and try again.')).toBeVisible()
})
