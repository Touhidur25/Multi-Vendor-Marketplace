import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

// no session persistence: each client must stay independent in tests
const opts = { auth: { persistSession: false, autoRefreshToken: false } }

export const serviceClient = createClient(url, serviceKey, opts)
export const newAnonClient = () => createClient(url, anonKey, opts)

export async function createTestUser(label) {
  const email = `rls-${label}-${randomUUID().slice(0, 8)}@example.com`
  const password = `Pw-${randomUUID()}`

  const { data, error } = await serviceClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Test ${label}` },
  })
  if (error) throw error

  const client = newAnonClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email, password })
  if (signInError) throw signInError

  return { id: data.user.id, email, client }
}

export async function deleteTestUser(id) {
  await serviceClient.auth.admin.deleteUser(id)
}