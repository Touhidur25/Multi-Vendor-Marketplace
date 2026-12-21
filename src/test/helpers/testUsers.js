import { createClient } from '@supabase/supabase-js'
import { createHmac, randomUUID } from 'node:crypto'

const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

const opts = { auth: { persistSession: false, autoRefreshToken: false } }

export const serviceClient = createClient(url, serviceKey, opts)
export const newAnonClient = () => createClient(url, anonKey, opts)

function base32Decode(input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const clean = input.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase()

  let bits = ''
  for (const ch of clean) {
    const value = alphabet.indexOf(ch)
    if (value === -1) throw new Error('invalid base32 character in TOTP secret')
    bits += value.toString(2).padStart(5, '0')
  }

  const bytes = []
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2))
  }
  return Buffer.from(bytes)
}

export function totpCode(secret, now = Date.now()) {
  const counter = Math.floor(now / 1000 / 30)
  const message = Buffer.alloc(8)
  message.writeBigUInt64BE(BigInt(counter))

  const hmac = createHmac('sha1', base32Decode(secret)).update(message).digest()
  const offset = hmac[hmac.length - 1] & 0xf
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3]

  return String(binary % 1_000_000).padStart(6, '0')
}


export async function enrollAndVerifyTotp(client) {
  const { data, error } = await client.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: `test-${randomUUID().slice(0, 8)}`,
  })
  if (error) throw error

  const { error: verifyError } = await client.auth.mfa.challengeAndVerify({
    factorId: data.id,
    code: totpCode(data.totp.secret),
  })
  if (verifyError) throw verifyError

  return { factorId: data.id, secret: data.totp.secret }
}

export async function createTestUser(label, options = {}) {
  const withMfa = options.mfa ?? label === 'admin'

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

  if (withMfa) await enrollAndVerifyTotp(client)

  return { id: data.user.id, email, password, client }
}

export async function signInFresh(user) {
  const client = newAnonClient()
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  })
  if (error) throw error
  return client
}

export async function deleteTestUser(id) {
  await serviceClient.auth.admin.deleteUser(id)
}