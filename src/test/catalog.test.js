// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import {
  serviceClient,
  newAnonClient,
  createTestUser,
  deleteTestUser,
} from './helpers/testUsers'

const tag = randomUUID().slice(0, 8)
const anon = newAnonClient()

let admin, seller, otherSeller, buyer
let activeSlug, hiddenSlug, storeId

beforeAll(async () => {
  admin = await createTestUser('admin') // gets a verified authenticator (aal2) automatically
  seller = await createTestUser('seller')
  otherSeller = await createTestUser('seller2')
  buyer = await createTestUser('buyer')

  for (const [user, role] of [
    [admin, 'admin'],
    [seller, 'seller'],
    [otherSeller, 'seller'],
  ]) {
    const { error } = await serviceClient.from('user_roles').insert({ user_id: user.id, role })
    if (error) throw error
  }

  activeSlug = `test-active-${tag}`
  hiddenSlug = `test-hidden-${tag}`
  const { error } = await serviceClient.from('categories').insert([
    { name: 'Active test category', slug: activeSlug, is_active: true },
    { name: 'Hidden test category', slug: hiddenSlug, is_active: false },
  ])
  if (error) throw error
})

afterAll(async () => {
  // stores first: they reference profiles with ON DELETE RESTRICT
  await serviceClient.from('stores').delete().like('slug', `%${tag}%`)
  await serviceClient.from('categories').delete().like('slug', `%${tag}%`)
  await serviceClient.from('brands').delete().like('slug', `%${tag}%`)
  for (const u of [admin, seller, otherSeller, buyer]) if (u) await deleteTestUser(u.id)
})

describe('categories', () => {
  it('shows only active categories to everyone', async () => {
    const { data, error } = await anon.from('categories').select('slug').like('slug', `%${tag}%`)
    expect(error).toBeNull()
    expect(data).toEqual([{ slug: activeSlug }])
  })

  it('lets an admin see inactive categories too', async () => {
    const { data } = await admin.client.from('categories').select('slug').like('slug', `%${tag}%`)
    expect(data).toHaveLength(2)
  })

  it('blocks non-admins from creating or editing categories', async () => {
    const { error } = await buyer.client
      .from('categories').insert({ name: 'Sneaky', slug: `sneaky-${tag}` })
    expect(error).not.toBeNull()

    const { data: edited } = await seller.client
      .from('categories').update({ name: 'Changed' }).eq('slug', activeSlug).select()
    expect(edited).toEqual([])

    const { data: row } = await serviceClient
      .from('categories').select('name').eq('slug', activeSlug).single()
    expect(row.name).toBe('Active test category')
  })

  it('lets an admin create a category and a brand', async () => {
    const category = await admin.client
      .from('categories').insert({ name: 'Admin category', slug: `admin-cat-${tag}` })
    expect(category.error).toBeNull()

    const brand = await admin.client
      .from('brands').insert({ name: `Brand ${tag}`, slug: `brand-${tag}` })
    expect(brand.error).toBeNull()
  })

  it('blocks non-admins from creating brands', async () => {
    const { error } = await seller.client
      .from('brands').insert({ name: `Nope ${tag}`, slug: `nope-${tag}` })
    expect(error).not.toBeNull()
  })
})

describe('stores', () => {
  const store = (suffix) => ({
    name: `Test store ${suffix}`,
    slug: `shop-${suffix}-${tag}`,
  })

  it('does not let a buyer open a store', async () => {
    const { error } = await buyer.client.from('stores').insert(store('buyer'))
    expect(error).not.toBeNull()
  })

  it('lets a seller open a store they own', async () => {
    const { error } = await seller.client.from('stores').insert(store('one'))
    expect(error).toBeNull()

    // Active stores are public and other test files create stores too, so always filter
    const { data } = await seller.client
      .from('stores').select('id, owner_id').eq('owner_id', seller.id).single()
    expect(data.owner_id).toBe(seller.id)
    storeId = data.id
  })

  it('allows only one open store per seller', async () => {
    const { error } = await seller.client.from('stores').insert(store('two'))
    expect(error).not.toBeNull()
  })

  it('does not let a seller change their own status or slug', async () => {
    const status = await seller.client.from('stores').update({ status: 'closed' }).eq('id', storeId)
    expect(status.error).not.toBeNull()

    const slug = await seller.client.from('stores').update({ slug: `taken-${tag}` }).eq('id', storeId)
    expect(slug.error).not.toBeNull()
  })

  it('does not let another seller edit the store', async () => {
    const { data } = await otherSeller.client
      .from('stores').update({ name: 'Hijacked' }).eq('id', storeId).select()
    expect(data).toEqual([])

    const { data: row } = await serviceClient.from('stores').select('name').eq('id', storeId).single()
    expect(row.name).toBe('Test store one')
  })

  it('shows active stores to everyone and hides them once an admin suspends them', async () => {
    const before = await anon.from('stores').select('id').eq('id', storeId)
    expect(before.data).toHaveLength(1)

    const otherSellerView = await otherSeller.client.from('stores').select('id').eq('id', storeId)
    expect(otherSellerView.data).toHaveLength(1) // an active store is public

    const notAdmin = await seller.client.rpc('admin_set_store_status', {
      p_store_id: storeId,
      p_status: 'suspended',
    })
    expect(notAdmin.error).not.toBeNull()

    const suspend = await admin.client.rpc('admin_set_store_status', {
      p_store_id: storeId,
      p_status: 'suspended',
    })
    expect(suspend.error).toBeNull()

    const after = await anon.from('stores').select('id').eq('id', storeId)
    expect(after.data).toEqual([])

    // the owner still sees their own suspended store
    const own = await seller.client.from('stores').select('status').eq('id', storeId).single()
    expect(own.data.status).toBe('suspended')
  })
})