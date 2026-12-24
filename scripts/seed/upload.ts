/** Sends .seed/locations.jsonl to Supabase. Safe to repeat: known photos are left alone. */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import type { Location } from './seed.ts'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.seed (see README, "Seeding").')
  process.exit(1)
}
const rows = readFileSync(process.argv[2] ?? '.seed/locations.jsonl', 'utf8').split('\n').filter(Boolean)
  .map((l) => { const { kind: _kind, ...row } = JSON.parse(l) as Location; return row })
const db = createClient(url, key, { auth: { persistSession: false } })
for (let i = 0; i < rows.length; i += 500) {
  const { error } = await db.from('locations').upsert(rows.slice(i, i + 500), { onConflict: 'image_id', ignoreDuplicates: true })
  if (error) { console.error(`Upload stopped: ${error.message}`); process.exit(1) }
}
const { count, error } = await db.from('locations').select('id', { count: 'exact', head: true }).is('broken_at', null)
if (error) { console.error(error.message); process.exit(1) }
console.log(`Sent ${rows.length} locations. The game now has ${count} usable ones.`)
