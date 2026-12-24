// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, newAnonClient, createTestUser, deleteTestUser } from './helpers/testUsers'

const tag = randomUUID().slice(0, 8)
const anon = newAnonClient()

let seller, otherSeller
let storeId, suspendedStoreId, parentId, childId
const slugs = {}
let coverPath

async function makeStore(owner, suffix, status = 'active') {
  const { data, error } = await serviceClient
    .from('stores')
    .insert({ owner_id: owner.id, name: `Front ${suffix}`, slug: `front-${suffix}-${tag}`, status })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

async function makeCategory(suffix, parent_id = null) {
  const { data, error } = await serviceClient
    .from('categories')
    .insert({ name: `Front ${suffix}`, slug: `front-cat-${suffix}-${tag}`, parent_id })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

async function makeProduct(key, fields) {
  slugs[key] = `front-${key}-${tag}`
  const { data, error } = await serviceClient
    .from('products')
    .insert({
      store_id: storeId,
      category_id: childId,
      slug: slugs[key],
      status: 'published',
      published_at: new Date().toISOString(),
      ...fields,
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

async function makeVariant(productId, sku, price, extra = {}) {
  const { error } = await serviceClient
    .from('product_variants')
    .insert({ product_id: productId, sku: `${sku}-${tag}`, price_minor: price, ...extra })
  if (error) throw error
}

beforeAll(async () => {
  seller = await createTestUser('seller')
  otherSeller = await createTestUser('seller2')

  storeId = await makeStore(seller, 'a')
  suspendedStoreId = await makeStore(otherSeller, 'b', 'suspended')
  parentId = await makeCategory('parent')
  childId = await makeCategory('child', parentId)

  // Mixed variants: the cheapest one is inactive and must be ignored
  const mixed = await makeProduct('mixed', { title: `Mixed phone ${tag}`, description: 'A phone for testing' })
  await makeVariant(mixed, 'A', 200000, { sort_order: 0 })
  await makeVariant(mixed, 'B', 150000, { sale_price_minor: 120000, sort_order: 1 })
  await makeVariant(mixed, 'C', 10000, { is_active: false, sort_order: 2 })

  coverPath = `${storeId}/${randomUUID()}-first.png`
  await serviceClient.from('product_images').insert([
    { product_id: mixed, path: `${storeId}/${randomUUID()}-second.png`, sort_order: 1 },
    { product_id: mixed, path: coverPath, sort_order: 0 },
  ])

  const inactiveOnly = await makeProduct('inactive', { title: `No active variant ${tag}` })
  await makeVariant(inactiveOnly, 'I', 5000, { is_active: false })

  const draft = await makeProduct('draft', { title: `Draft ${tag}`, status: 'draft', published_at: null })
  await makeVariant(draft, 'D', 5000)

  const pending = await makeProduct('pending', { title: `Pending ${tag}`, status: 'pending_review', published_at: null })
  await makeVariant(pending, 'P', 5000)

  // Published, but the store is suspended
  slugs.suspended = `front-suspended-${tag}`
  const { data: suspended, error } = await serviceClient
    .from('products')
    .insert({
      store_id: suspendedStoreId,
      category_id: childId,
      title: `Suspended store product ${tag}`,
      slug: slugs.suspended,
      status: 'published',
      published_at: new Date().toISOString(),
    })
    .select('id')
    .single()
  if (error) throw error
  await makeVariant(suspended.id, 'S', 5000)

  const zebra = await makeProduct('zebra', {
    title: `Zebra Mug ${tag}`,
    description: 'A striped ceramic mug',
    category_id: parentId,
  })
  await makeVariant(zebra, 'Z', 5000)
})

afterAll(async () => {
  await serviceClient.from('products').delete().like('slug', `%${tag}%`)
  await serviceClient.from('stores').delete().like('slug', `%${tag}%`)
  await serviceClient.from('categories').delete().like('slug', `%${tag}%`)
  for (const u of [seller, otherSeller]) if (u) await deleteTestUser(u.id)
})

const listed = (client = anon) =>
  client.from('storefront_products').select('slug').like('slug', `%${tag}%`)

describe('what buyers can see', () => {
  it('lists only published products that can be bought, from active stores', async () => {
    const { data, error } = await listed()
    expect(error).toBeNull()
    expect(data.map((r) => r.slug).sort()).toEqual([slugs.mixed, slugs.zebra].sort())
  })

  it('does not show a seller their own drafts through the storefront', async () => {
    const { data } = await listed(seller.client)
    expect(data.map((r) => r.slug)).not.toContain(slugs.draft)
    expect(data.map((r) => r.slug)).not.toContain(slugs.pending)
  })

  it('works out the cheapest active price, the price before sale, and the cover image', async () => {
    const { data } = await anon
      .from('storefront_products')
      .select('min_price_minor, compare_at_minor, on_sale, variant_count, cover_path, store_slug, store_name')
      .eq('slug', slugs.mixed)
      .single()

    expect(data.min_price_minor).toBe(120000) // the inactive 10000 variant is ignored
    expect(data.compare_at_minor).toBe(150000)
    expect(data.on_sale).toBe(true)
    expect(data.variant_count).toBe(2)
    expect(data.cover_path).toBe(coverPath)
    expect(data.store_slug).toBe(`front-a-${tag}`)
    expect(data.store_name).toBe('Front a')
  })
})

describe('search, filters and sorting', () => {
  it('finds products by part of the title or description', async () => {
    const byTitle = await listed().or('title.ilike.*zebra*,description.ilike.*zebra*')
    expect(byTitle.data.map((r) => r.slug)).toEqual([slugs.zebra])

    const byDescription = await listed().or('title.ilike.*striped*,description.ilike.*striped*')
    expect(byDescription.data.map((r) => r.slug)).toEqual([slugs.zebra])

    const partial = await listed().or('title.ilike.*zeb*,description.ilike.*zeb*')
    expect(partial.data.map((r) => r.slug)).toEqual([slugs.zebra])
  })

  it('sorts and filters by the effective price', async () => {
    const asc = await anon
      .from('storefront_products').select('slug').like('slug', `%${tag}%`)
      .order('min_price_minor', { ascending: true })
    expect(asc.data.map((r) => r.slug)).toEqual([slugs.zebra, slugs.mixed])

    const desc = await anon
      .from('storefront_products').select('slug').like('slug', `%${tag}%`)
      .order('min_price_minor', { ascending: false })
    expect(desc.data.map((r) => r.slug)).toEqual([slugs.mixed, slugs.zebra])

    const cheap = await listed().lte('min_price_minor', 100000)
    expect(cheap.data.map((r) => r.slug)).toEqual([slugs.zebra])

    const pricey = await listed().gte('min_price_minor', 100000)
    expect(pricey.data.map((r) => r.slug)).toEqual([slugs.mixed])
  })

  it('filters by category', async () => {
    const child = await listed().in('category_id', [childId])
    expect(child.data.map((r) => r.slug)).toEqual([slugs.mixed])

    const both = await listed().in('category_id', [parentId, childId])
    expect(both.data.map((r) => r.slug).sort()).toEqual([slugs.mixed, slugs.zebra].sort())
  })

  it('reports a page past the end so the page can handle it', async () => {
    const res = await anon
      .from('storefront_products')
      .select('id', { count: 'exact' })
      .like('slug', `%${tag}%`)
      .range(50, 61)
    expect(res.error?.code).toBe('PGRST103')
  })
})