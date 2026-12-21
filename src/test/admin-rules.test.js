// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, createTestUser, deleteTestUser } from './helpers/testUsers'

let buyer, seller, admin

const application = {
  business_name: 'Admin Shop',
  business_type: 'individual',
  contact_phone: '01700000000',
  business_address: 'Dhaka',
}

beforeAll(async () => {
  buyer = await createTestUser('buyer')
  seller = await createTestUser('seller')
  admin = await createTestUser('admin')

  const { error: sellerError } = await serviceClient
    .from('user_roles').insert({ user_id: seller.id, role: 'seller' })
  if (sellerError) throw sellerError

  const { error: adminError } = await serviceClient
    .from('user_roles').insert({ user_id: admin.id, role: 'admin' })
  if (adminError) throw adminError
})

afterAll(async () => {
  for (const u of [buyer, seller, admin]) if (u) await deleteTestUser(u.id)
})

describe('admin and seller are mutually exclusive', () => {
  it('blocks giving the seller role to an admin', async () => {
    const { error } = await serviceClient
      .from('user_roles').insert({ user_id: admin.id, role: 'seller' })
    expect(error).not.toBeNull()

    const { data } = await serviceClient.from('user_roles').select('role').eq('user_id', admin.id)
    expect(data.map((r) => r.role).sort()).toEqual(['admin', 'buyer'])
  })

  it('blocks giving the admin role to a seller', async () => {
    const { error } = await serviceClient
      .from('user_roles').insert({ user_id: seller.id, role: 'admin' })
    expect(error).not.toBeNull()
  })

  it('does not let an admin start or submit a seller application', async () => {
    const { error: insertError } = await admin.client.from('seller_profiles').insert(application)
    expect(insertError).not.toBeNull()

    const { error: submitError } = await admin.client.rpc('submit_seller_application')
    expect(submitError).not.toBeNull()
  })
})

describe('admin overview', () => {
  it('hides platform stats from non-admins', async () => {
    const { error } = await buyer.client.rpc('admin_dashboard_stats')
    expect(error).not.toBeNull()
  })

  it('gives admins the platform numbers', async () => {
    const { data, error } = await admin.client.rpc('admin_dashboard_stats')
    expect(error).toBeNull()
    expect(data.users.total).toBeGreaterThanOrEqual(3)
    expect(data.roles.admins).toBeGreaterThanOrEqual(1)
    expect(data.roles.sellers).toBeGreaterThanOrEqual(1)
    expect(typeof data.applications.approved).toBe('number')
  })

  it('hides the user list from non-admins', async () => {
    const { error } = await seller.client.rpc('admin_list_users', { p_limit: 10 })
    expect(error).not.toBeNull()
  })

  it('gives admins the user list with emails and roles', async () => {
    const { data, error } = await admin.client.rpc('admin_list_users', { p_limit: 200 })
    expect(error).toBeNull()

    const row = data.find((u) => u.id === buyer.id)
    expect(row.email).toBe(buyer.email)
    expect(row.roles).toEqual(['buyer'])
  })
})