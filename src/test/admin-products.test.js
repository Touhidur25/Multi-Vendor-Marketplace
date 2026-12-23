// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, newAnonClient, createTestUser, deleteTestUser } from './helpers/testUsers'

const tag = randomUUID().slice(0, 8)
const anon = newAnonClient()

let admin, seller, buyer
let storeId, categoryId, pendingId, publishedId

async function insertProduct(suffix, fields) {
  const { data, error } = await serviceClient
    .from('products')
    .insert({
      store_id: storeId,
      category_id: categoryId,
      title: `Moderation ${suffix}`,
      slug: `mod-${suffix}-${tag}`,
      ...fields,
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

beforeAll(async () => {
  admin = await createTestUser('admin') // verified authenticator (aal2) automatically
  seller = await createTestUser('seller')
  buyer = await createTestUser('buyer')

  for (const [user, role] of [
    [admin, 'admin'],
    [seller, 'seller'],
  ]) {
    const { error } = await serviceClient.from('user_roles').insert({ user_id: user.id, role })
    if (error) throw error
  }

  const store = await serviceClient
    .from('stores')
    .insert({ owner_id: seller.id, name: 'Moderation store', slug: `mod-store-${tag}` })
    .select('id')
    .single()
  if (store.error) throw store.error
  storeId = store.data.id

  const category = await serviceClient
    .from('categories')
    .insert({ name: 'Moderation category', slug: `mod-cat-${tag}` })
    .select('id')
    .single()
  if (category.error) throw category.error
  categoryId = category.data.id

  pendingId = await insertProduct('pending', {
    status: 'pending_review',
    submitted_at: new Date().toISOString(),
  })
  publishedId = await insertProduct('published', {
    status: 'published',
    published_at: new Date().toISOString(),
  })

  const variant = await serviceClient
    .from('product_variants')
    .insert({ product_id: pendingId, sku: `MOD-${tag}`, price_minor: 99900 })
  if (variant.error) throw variant.error

  const image = await serviceClient
    .from('product_images')
    .insert({ product_id: pendingId, path: `${storeId}/${randomUUID()}.png` })
  if (image.error) throw image.error
})

afterAll(async () => {
  await serviceClient.from('products').delete().like('slug', `%${tag}%`)
  await serviceClient.from('stores').delete().like('slug', `%${tag}%`)
  await serviceClient.from('categories').delete().like('slug', `%${tag}%`)
  for (const u of [admin, seller, buyer]) if (u) await deleteTestUser(u.id)
})

describe('admin overview numbers', () => {
  it('counts stores and products for admins only', async () => {
    const denied = await buyer.client.rpc('admin_dashboard_stats')
    expect(denied.error).not.toBeNull()

    const { data, error } = await admin.client.rpc('admin_dashboard_stats')
    expect(error).toBeNull()
    expect(data.stores.total).toBeGreaterThanOrEqual(1)
    expect(data.products.pending_review).toBeGreaterThanOrEqual(1)
    expect(data.products.published).toBeGreaterThanOrEqual(1)
  })
})

describe('moderation page query', () => {
  it('gives admins the product with its store, seller, variants and images', async () => {
    const { data, error } = await admin.client
      .from('products')
      .select(
        '*, stores(name, slug, profiles!owner_id(full_name)), categories(name), brands(name), product_variants(*), product_images(*)',
      )
      .eq('id', pendingId)
      .single()

    expect(error).toBeNull()
    expect(data.stores.name).toBe('Moderation store')
    expect(data.stores.profiles.full_name).toBe('Test seller')
    expect(data.categories.name).toBe('Moderation category')
    expect(data.product_variants).toHaveLength(1)
    expect(data.product_images).toHaveLength(1)
  })

  it('shows buyers none of it', async () => {
    const { data } = await buyer.client.from('products').select('id').eq('id', pendingId)
    expect(data).toEqual([])
  })
})

describe('taking a published product down', () => {
  it('needs an admin and a reason', async () => {
    const notAdmin = await seller.client.rpc('admin_unpublish_product', {
      p_product_id: publishedId,
      p_reason: 'I want it gone',
    })
    expect(notAdmin.error).not.toBeNull()

    const noReason = await admin.client.rpc('admin_unpublish_product', {
      p_product_id: publishedId,
      p_reason: '   ',
    })
    expect(noReason.error).not.toBeNull()
  })

  it('only works on published products', async () => {
    const { error } = await admin.client.rpc('admin_unpublish_product', {
      p_product_id: pendingId,
      p_reason: 'Not live yet',
    })
    expect(error).not.toBeNull()
  })

  it('hides it from buyers and shows the seller why', async () => {
    const before = await anon.from('products').select('id').eq('id', publishedId)
    expect(before.data).toHaveLength(1)

    const { error } = await admin.client.rpc('admin_unpublish_product', {
      p_product_id: publishedId,
      p_reason: 'Prohibited item',
    })
    expect(error).toBeNull()

    const after = await anon.from('products').select('id').eq('id', publishedId)
    expect(after.data).toEqual([])

    const { data } = await seller.client
      .from('products').select('status, rejection_reason').eq('id', publishedId).single()
    expect(data).toEqual({ status: 'rejected', rejection_reason: 'Prohibited item' })
  })
})