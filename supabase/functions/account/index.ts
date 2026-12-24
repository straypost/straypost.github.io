import { admin, caller, Refusal, serve } from '../_shared/http.ts'

// Deletes the caller's account. Profile, games and rounds go with it through cascades.
serve(async (body, req) => {
  if (body.action !== 'delete') throw new Refusal('bad_request')
  const user = await caller(req)
  if (!user) throw new Refusal('sign_in', 401)
  const { data: profile } = await admin.from('profiles').select('display_name').eq('id', user.id).maybeSingle()
  if (body.confirm !== (profile?.display_name ?? 'delete')) throw new Refusal('bad_request')
  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) throw error
  return { deleted: true }
})
