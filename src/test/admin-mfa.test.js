import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import {
  serviceClient,
  createTestUser,
  deleteTestUser,
  enrollAndVerifyTotp,
  signInFresh,
} from './helpers/testUsers'

let admin, buyer

beforeAll(async () => {
  admin = await createTestUser('mfaadmin', { mfa: false })
  buyer = await createTestUser('mfabuyer', { mfa: false })

  const { error } = await serviceClient
    .from('user_roles').insert({ user_id: admin.id, role: 'admin' })
  if (error) throw error
})

afterAll(async () => {
  for (const u of [admin, buyer]) if (u) await deleteTestUser(u.id)
})

describe('admin MFA', () => {
  it('blocks an admin whose session has not passed the second factor', async () => {
    const stats = await admin.client.rpc('admin_dashboard_stats')
    expect(stats.error).not.toBeNull()

    const users = await admin.client.rpc('admin_list_users', { p_limit: 5 })
    expect(users.error).not.toBeNull()

    const { data } = await admin.client.from('profiles').select('id').eq('id', buyer.id)
    expect(data).toEqual([])
  })

  it('lets the admin in after the authenticator code is verified', async () => {
    await enrollAndVerifyTotp(admin.client)

    const { data, error } = await admin.client.rpc('admin_dashboard_stats')
    expect(error).toBeNull()
    expect(data.roles.admins).toBeGreaterThanOrEqual(1)
  })

  it('asks for the second factor again on a new password-only session', async () => {
    const fresh = await signInFresh(admin)
    const { error } = await fresh.rpc('admin_dashboard_stats')
    expect(error).not.toBeNull()
  })

  it('does not treat MFA as admin: a buyer with aal2 is still refused', async () => {
    await enrollAndVerifyTotp(buyer.client)

    const { error } = await buyer.client.rpc('admin_dashboard_stats')
    expect(error).not.toBeNull()
  })
})