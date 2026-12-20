// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, newAnonClient, createTestUser, deleteTestUser } from './helpers/testUsers'

let buyerA, buyerB, admin

beforeAll(async () => {
  buyerA = await createTestUser('buyerA')
  buyerB = await createTestUser('buyerB')
  admin = await createTestUser('admin')
  const { error } = await serviceClient.from('user_roles').insert({ user_id: admin.id, role: 'admin' })
  if (error) throw error
})

afterAll(async () => {
  for (const u of [buyerA, buyerB, admin]) if (u) await deleteTestUser(u.id)
})

describe('identity', () => {
  it('creates a profile and a buyer role for every new user', async () => {
    const { data: profile } = await buyerA.client.from('profiles').select('*').eq('id', buyerA.id).single()
    expect(profile.full_name).toBe('Test buyerA')
    expect(profile.status).toBe('active')

    const { data: roles } = await buyerA.client.from('user_roles').select('role')
    expect(roles).toEqual([{ role: 'buyer' }])
  })

  it('hides profiles from logged-out visitors', async () => {
    const { error } = await newAnonClient().from('profiles').select('id')
    expect(error).not.toBeNull()
  })

  it('blocks self role escalation', async () => {
    const { error: insertError } = await buyerA.client
      .from('user_roles').insert({ user_id: buyerA.id, role: 'admin' })
    expect(insertError).not.toBeNull()

    const { error: updateError } = await buyerA.client
      .from('user_roles').update({ role: 'admin' }).eq('user_id', buyerA.id)
    expect(updateError).not.toBeNull()

    const { data } = await serviceClient.from('user_roles').select('role').eq('user_id', buyerA.id)
    expect(data.map((r) => r.role)).toEqual(['buyer'])
  })

  it('blocks a user from changing their own status', async () => {
    const { error } = await buyerA.client
      .from('profiles').update({ status: 'suspended' }).eq('id', buyerA.id)
    expect(error).not.toBeNull()

    const { data } = await serviceClient.from('profiles').select('status').eq('id', buyerA.id).single()
    expect(data.status).toBe('active')
  })

  it('does not let a user read or edit another profile', async () => {
    const { data: updated } = await buyerA.client
      .from('profiles').update({ full_name: 'Hacked' }).eq('id', buyerB.id).select()
    expect(updated).toEqual([])

    const { data: seen } = await buyerA.client.from('profiles').select('id').eq('id', buyerB.id)
    expect(seen).toEqual([])

    const { data: fresh } = await serviceClient.from('profiles').select('full_name').eq('id', buyerB.id).single()
    expect(fresh.full_name).toBe('Test buyerB')
  })

  it('lets an admin read any profile', async () => {
    const { data } = await admin.client.from('profiles').select('id').eq('id', buyerA.id)
    expect(data).toHaveLength(1)
  })
})

describe('addresses', () => {
  const addr = { recipient_name: 'First', phone: '01700000000', city: 'Dhaka', address_line1: 'Road 1' }

  it('lets a user manage only their own addresses', async () => {
    const { error } = await buyerA.client.from('user_addresses').insert(addr)
    expect(error).toBeNull()

    const { data: bSees } = await buyerB.client.from('user_addresses').select('id')
    expect(bSees).toEqual([])

    const { error: spoof } = await buyerB.client
      .from('user_addresses').insert({ ...addr, user_id: buyerA.id })
    expect(spoof).not.toBeNull()
  })

  it('keeps only one default address per user', async () => {
    await buyerA.client.from('user_addresses').insert({ ...addr, recipient_name: 'One', is_default: true })
    await buyerA.client.from('user_addresses').insert({ ...addr, recipient_name: 'Two', is_default: true })

    const { data } = await buyerA.client.from('user_addresses').select('recipient_name').eq('is_default', true)
    expect(data).toEqual([{ recipient_name: 'Two' }])
  })
})

describe('seller application', () => {
  const application = {
    business_name: 'Test Shop',
    business_type: 'individual',
    contact_phone: '01700000000',
    business_address: 'Dhaka',
  }
  let applicationId

  it('does not allow creating an already-approved application', async () => {
    const { error } = await buyerA.client
      .from('seller_profiles').insert({ ...application, status: 'approved' })
    expect(error).not.toBeNull()
  })

  it('lets a buyer save and submit an application, then locks it', async () => {
    const { error } = await buyerA.client.from('seller_profiles').insert(application)
    expect(error).toBeNull()

    const { data: row } = await buyerA.client.from('seller_profiles').select('id').single()
    applicationId = row.id

    const { error: submitError } = await buyerA.client.rpc('submit_seller_application')
    expect(submitError).toBeNull()

    const { data: edited } = await buyerA.client
      .from('seller_profiles').update({ business_name: 'Changed' }).eq('id', applicationId).select()
    expect(edited).toEqual([])
  })

  it('hides an application from other buyers', async () => {
    const { data } = await buyerB.client.from('seller_profiles').select('id')
    expect(data).toEqual([])
  })

  it('does not let a non-admin review applications', async () => {
    const { error } = await buyerA.client.rpc('admin_review_seller_application', {
      p_application_id: applicationId,
      p_decision: 'approved',
    })
    expect(error).not.toBeNull()
  })

  it('lets an admin approve, which grants the seller role', async () => {
    const { error } = await admin.client.rpc('admin_review_seller_application', {
      p_application_id: applicationId,
      p_decision: 'approved',
    })
    expect(error).toBeNull()

    const { data: roles } = await buyerA.client.from('user_roles').select('role')
    expect(roles.map((r) => r.role).sort()).toEqual(['buyer', 'seller'])
  })
})