// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, newAnonClient, createTestUser, deleteTestUser } from './helpers/testUsers'

const tag = randomUUID().slice(0, 8)
const anon = newAnonClient()

let admin, seller, otherSeller
let buyers = []
let storeId, categoryId, productId, draftProductId, emptyProductId
const v = {} // variant ids by name
const slugs = {}

async function makeProduct(key, status = 'published') {
  slugs[key] = `inv-${key}-${tag}`
  const { data, error } = await serviceClient
    .from('products')
    .insert({
      store_id: storeId,
      category_id: categoryId,
      title: `Inventory ${key}`,
      slug: slugs[key],
      status,
      published_at: status === 'published' ? new Date().toISOString() : null,
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

async function makeVariant(name, product, stock = 0, extra = {}) {
  const { data, error } = await serviceClient
    .from('product_variants')
    .insert({ product_id: product, sku: `${name}-${tag}`, price_minor: 10000, ...extra })
    .select('id')
    .single()
  if (error) throw error
  v[name] = data.id

  if (stock > 0) {
    const res = await serviceClient.from('inventory').update({ on_hand: stock }).eq('variant_id', data.id)
    if (res.error) throw res.error
  }
}

const stockOf = async (variantId) => {
  const { data, error } = await serviceClient
    .from('inventory').select('on_hand, reserved, available').eq('variant_id', variantId).single()
  if (error) throw error
  return data
}

const reserve = (userId, items, groupId = randomUUID()) =>
  serviceClient.rpc('reserve_stock', { p_user_id: userId, p_items: items, p_group_id: groupId })

const item = (name, quantity = 1) => ({ variant_id: v[name], quantity })

beforeAll(async () => {
  admin = await createTestUser('admin') // verified authenticator (aal2) automatically
  seller = await createTestUser('seller')
  otherSeller = await createTestUser('seller2')
  buyers = await Promise.all([1, 2, 3, 4, 5].map((n) => createTestUser(`buyer${n}`)))

  for (const [user, role] of [
    [admin, 'admin'],
    [seller, 'seller'],
    [otherSeller, 'seller'],
  ]) {
    const { error } = await serviceClient.from('user_roles').insert({ user_id: user.id, role })
    if (error) throw error
  }

  const store = await serviceClient
    .from('stores')
    .insert({ owner_id: seller.id, name: 'Inventory store', slug: `inv-store-${tag}` })
    .select('id')
    .single()
  if (store.error) throw store.error
  storeId = store.data.id

  const category = await serviceClient
    .from('categories')
    .insert({ name: 'Inventory category', slug: `inv-cat-${tag}` })
    .select('id')
    .single()
  if (category.error) throw category.error
  categoryId = category.data.id

  productId = await makeProduct('main')
  draftProductId = await makeProduct('draft', 'draft')
  emptyProductId = await makeProduct('empty')

  await makeVariant('A', productId) // stocked through the seller function in the tests
  await makeVariant('B', productId, 3)
  await makeVariant('C', productId, 3) // three units, five buyers
  await makeVariant('D', productId, 1) // the last unit
  await makeVariant('E', productId, 10)
  await makeVariant('F', productId, 10)
  await makeVariant('L', productId, 4) // low (threshold is 5)
  await makeVariant('X', productId, 5, { is_active: false })
  await makeVariant('Y', draftProductId, 5)
  await makeVariant('Z', emptyProductId, 0)
})

afterAll(async () => {
  // Movements are append-only and stay behind. Everything else is removed.
  await serviceClient.from('products').delete().like('slug', `%${tag}%`)
  await serviceClient.from('stores').delete().like('slug', `%${tag}%`)
  await serviceClient.from('categories').delete().like('slug', `%${tag}%`)
  for (const u of [admin, seller, otherSeller, ...buyers]) if (u) await deleteTestUser(u.id)
})

describe('stock records', () => {
  it('gives every new variant an inventory row with no stock', async () => {
    expect(await stockOf(v.A)).toEqual({ on_hand: 0, reserved: 0, available: 0 })
  })

  it('lets the seller add and remove stock, and keeps a history', async () => {
    const add = await seller.client.rpc('seller_adjust_stock', {
      p_variant_id: v.A,
      p_delta: 10,
      p_reason: 'First delivery',
    })
    expect(add.error).toBeNull()
    expect(add.data).toMatchObject({ on_hand: 10, reserved: 0, available: 10 })

    const remove = await seller.client.rpc('seller_adjust_stock', {
      p_variant_id: v.A,
      p_delta: -3,
      p_reason: 'Damaged in storage',
    })
    expect(remove.error).toBeNull()
    expect(remove.data).toMatchObject({ on_hand: 7, available: 7 })

    const { data: history } = await seller.client
      .from('inventory_movements')
      .select('kind, on_hand_delta, on_hand_after, reason')
      .eq('variant_id', v.A)
      .order('created_at', { ascending: true })

    expect(history).toEqual([
      { kind: 'adjustment', on_hand_delta: 10, on_hand_after: 10, reason: 'First delivery' },
      { kind: 'adjustment', on_hand_delta: -3, on_hand_after: 7, reason: 'Damaged in storage' },
    ])
  })

  it('rejects adjustments that make no sense, or come from the wrong person', async () => {
    const call = (client, args) => client.rpc('seller_adjust_stock', { p_variant_id: v.A, ...args })

    expect((await call(seller.client, { p_delta: 0, p_reason: 'Nothing' })).error).not.toBeNull()
    expect((await call(seller.client, { p_delta: 5, p_reason: '   ' })).error).not.toBeNull()
    expect((await call(seller.client, { p_delta: -100, p_reason: 'Too many' })).error).not.toBeNull()
    expect((await call(otherSeller.client, { p_delta: 5, p_reason: 'Not mine' })).error).not.toBeNull()
    expect((await call(buyers[0].client, { p_delta: 5, p_reason: 'Not a seller' })).error).not.toBeNull()

    expect((await stockOf(v.A)).on_hand).toBe(7)
  })

  it('keeps the counts out of the seller’s hands, except the low-stock threshold', async () => {
    const direct = await seller.client.from('inventory').update({ on_hand: 999 }).eq('variant_id', v.A)
    expect(direct.error).not.toBeNull()

    const threshold = await seller.client
      .from('inventory').update({ low_stock_threshold: 8 }).eq('variant_id', v.A).select('low_stock_threshold')
    expect(threshold.error).toBeNull()
    expect(threshold.data).toEqual([{ low_stock_threshold: 8 }])

    expect((await stockOf(v.A)).on_hand).toBe(7)
  })
})

describe('who can see the numbers', () => {
  it('shows stock only to the store owner and admins', async () => {
    expect((await anon.from('inventory').select('variant_id')).error).not.toBeNull()

    for (const user of [buyers[0], otherSeller]) {
      const { data } = await user.client.from('inventory').select('variant_id').eq('variant_id', v.A)
      expect(data).toEqual([])

      const history = await user.client.from('inventory_movements').select('id').eq('variant_id', v.A)
      expect(history.data).toEqual([])
    }

    const own = await seller.client.from('inventory').select('variant_id').eq('variant_id', v.A)
    expect(own.data).toHaveLength(1)
    const asAdmin = await admin.client.from('inventory').select('variant_id').eq('variant_id', v.A)
    expect(asAdmin.data).toHaveLength(1)
  })

  it('keeps reservation functions away from every user', async () => {
    const args = { p_user_id: buyers[0].id, p_items: [item('B')] }

    for (const client of [buyers[0].client, seller.client, admin.client, anon]) {
      expect((await client.rpc('reserve_stock', args)).error).not.toBeNull()
      expect((await client.rpc('commit_reservations', { p_group_id: randomUUID() })).error).not.toBeNull()
      expect((await client.rpc('release_reservations', { p_group_id: randomUUID() })).error).not.toBeNull()
      expect((await client.rpc('release_expired_reservations')).error).not.toBeNull()
    }

    expect((await stockOf(v.B)).reserved).toBe(0)
  })
})

describe('reserving stock', () => {
  const g1 = randomUUID()

  it('holds stock for the checkout window (15 minutes by default)', async () => {
    const { data, error } = await reserve(buyers[0].id, [item('A', 2)], g1)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data[0]).toMatchObject({ reserved_variant_id: v.A, reserved_quantity: 2 })

    const minutes = (new Date(data[0].reserved_until).getTime() - Date.now()) / 60000
    expect(minutes).toBeGreaterThan(14)
    expect(minutes).toBeLessThan(16)

    expect(await stockOf(v.A)).toEqual({ on_hand: 7, reserved: 2, available: 5 })

    const { data: movements } = await serviceClient
      .from('inventory_movements').select('kind, reserved_delta, reserved_after')
      .eq('variant_id', v.A).eq('kind', 'reserve')
    expect(movements).toEqual([{ kind: 'reserve', reserved_delta: 2, reserved_after: 2 }])
  })

  it('is all or nothing: one short line fails the whole checkout', async () => {
    const group = randomUUID()
    const { error } = await reserve(buyers[1].id, [item('A', 100), item('B', 1)], group)
    expect(error.message).toContain('insufficient_stock')

    expect((await stockOf(v.B)).reserved).toBe(0)
    expect((await stockOf(v.A)).reserved).toBe(2)

    const { data } = await serviceClient.from('inventory_reservations').select('id').eq('group_id', group)
    expect(data).toEqual([])
  })

  it('refuses variants that cannot be bought', async () => {
    for (const name of ['X', 'Y']) {
      // X is inactive, Y belongs to a draft product
      const { error } = await reserve(buyers[1].id, [item(name)])
      expect(error.message).toContain('variant_unavailable')
    }

    const garbage = await reserve(buyers[1].id, [{ variant_id: v.A, quantity: 0 }])
    expect(garbage.error).not.toBeNull()
  })

  it('uses the reservation time an admin sets', async () => {
    const set = (minutes) =>
      serviceClient.from('platform_settings').update({ value: minutes }).eq('key', 'reservation_minutes')

    const group = randomUUID()
    await set(5)
    try {
      const { data, error } = await reserve(buyers[2].id, [item('E')], group)
      expect(error).toBeNull()
      const minutes = (new Date(data[0].reserved_until).getTime() - Date.now()) / 60000
      expect(minutes).toBeGreaterThan(4)
      expect(minutes).toBeLessThan(6)
    } finally {
      await set(15)
      await serviceClient.rpc('release_reservations', { p_group_id: group })
    }
    expect((await stockOf(v.E)).reserved).toBe(0)
  })
})

describe('settling a reservation', () => {
  it('turns a paid hold into a sale, and a second call changes nothing', async () => {
    const group = randomUUID()
    await reserve(buyers[0].id, [item('A', 2)], group)
    expect((await stockOf(v.A)).reserved).toBe(4)

    const first = await serviceClient.rpc('commit_reservations', { p_group_id: group })
    expect(first.data).toEqual({ committed: 1, not_active: 0 })
    expect(await stockOf(v.A)).toEqual({ on_hand: 5, reserved: 2, available: 3 })

    const second = await serviceClient.rpc('commit_reservations', { p_group_id: group })
    expect(second.data).toEqual({ committed: 0, not_active: 1 })
    expect(await stockOf(v.A)).toEqual({ on_hand: 5, reserved: 2, available: 3 })

    const { data } = await serviceClient
      .from('inventory_movements').select('kind, on_hand_delta, reserved_delta')
      .eq('variant_id', v.A).eq('kind', 'sale')
    expect(data).toEqual([{ kind: 'sale', on_hand_delta: -2, reserved_delta: -2 }])
  })

  it('puts released stock back, and releasing twice is harmless', async () => {
    const group = randomUUID()
    await reserve(buyers[3].id, [item('B', 2)], group)
    expect((await stockOf(v.B)).reserved).toBe(2)

    const first = await serviceClient.rpc('release_reservations', { p_group_id: group, p_reason: 'payment failed' })
    expect(first.data).toEqual({ released: 1, not_active: 0 })
    expect(await stockOf(v.B)).toEqual({ on_hand: 3, reserved: 0, available: 3 })

    const second = await serviceClient.rpc('release_reservations', { p_group_id: group })
    expect(second.data).toEqual({ released: 0, not_active: 1 })
    expect(await stockOf(v.B)).toEqual({ on_hand: 3, reserved: 0, available: 3 })
  })

  it('does not release a hold that is still inside its time window', async () => {
    const group = randomUUID()
    await reserve(buyers[3].id, [item('B')], group)

    await serviceClient.rpc('release_expired_reservations')
    const { data } = await serviceClient.from('inventory_reservations').select('status').eq('group_id', group)
    expect(data).toEqual([{ status: 'active' }])

    await serviceClient.rpc('release_reservations', { p_group_id: group })
  })

  it('releases expired holds once, however many times the job runs', async () => {
    const group = randomUUID()
    await reserve(buyers[4].id, [item('B', 2)], group)
    expect((await stockOf(v.B)).reserved).toBe(2)

    const past = new Date(Date.now() - 60_000).toISOString()
    const aged = await serviceClient
      .from('inventory_reservations').update({ expires_at: past }).eq('group_id', group)
    expect(aged.error).toBeNull()

    const first = await serviceClient.rpc('release_expired_reservations')
    expect(first.error).toBeNull()
    expect(first.data).toBeGreaterThanOrEqual(1)
    expect(await stockOf(v.B)).toEqual({ on_hand: 3, reserved: 0, available: 3 })

    await serviceClient.rpc('release_expired_reservations')
    await serviceClient.rpc('release_expired_reservations')
    expect(await stockOf(v.B)).toEqual({ on_hand: 3, reserved: 0, available: 3 })

    const { data } = await serviceClient.from('inventory_reservations').select('status').eq('group_id', group)
    expect(data).toEqual([{ status: 'expired' }])
  })
})

describe('no overselling', () => {
  it('lets only three of five buyers take the last three units', async () => {
    const results = await Promise.all(buyers.map((b) => reserve(b.id, [item('C')])))

    const winners = results.filter((r) => !r.error)
    const losers = results.filter((r) => r.error)
    expect(winners).toHaveLength(3)
    expect(losers).toHaveLength(2)
    for (const loser of losers) expect(loser.error.message).toContain('insufficient_stock')

    expect(await stockOf(v.C)).toEqual({ on_hand: 3, reserved: 3, available: 0 })

    const { data } = await serviceClient
      .from('inventory_reservations').select('id').eq('variant_id', v.C).eq('status', 'active')
    expect(data).toHaveLength(3)
  })

  it('gives the very last unit to exactly one of two buyers', async () => {
    const results = await Promise.all([
      reserve(buyers[0].id, [item('D')]),
      reserve(buyers[1].id, [item('D')]),
    ])

    expect(results.filter((r) => !r.error)).toHaveLength(1)
    expect(results.filter((r) => r.error)).toHaveLength(1)
    expect(await stockOf(v.D)).toEqual({ on_hand: 1, reserved: 1, available: 0 })
  })

  it('does not deadlock when two checkouts want the same items in opposite order', async () => {
    const results = await Promise.all([
      reserve(buyers[0].id, [item('E'), item('F')]),
      reserve(buyers[1].id, [item('F'), item('E')]),
    ])

    expect(results.map((r) => r.error)).toEqual([null, null])
    expect(await stockOf(v.E)).toMatchObject({ reserved: 2 })
    expect(await stockOf(v.F)).toMatchObject({ reserved: 2 })
  })

  it('stops the seller from removing stock that buyers are holding', async () => {
    // C has 3 units on hand and all 3 are held
    const { error } = await seller.client.rpc('seller_adjust_stock', {
      p_variant_id: v.C,
      p_delta: -1,
      p_reason: 'Lost one',
    })
    expect(error).not.toBeNull()
    expect((await stockOf(v.C)).on_hand).toBe(3)
  })
})

describe('the history cannot be rewritten', () => {
  it('rejects updates and deletes, even from the server', async () => {
    const { data } = await serviceClient
      .from('inventory_movements').select('id').eq('variant_id', v.A).limit(1).single()

    const update = await serviceClient
      .from('inventory_movements').update({ reason: 'rewritten' }).eq('id', data.id)
    expect(update.error).not.toBeNull()

    const remove = await serviceClient.from('inventory_movements').delete().eq('id', data.id)
    expect(remove.error).not.toBeNull()

    const { data: still } = await serviceClient.from('inventory_movements').select('id').eq('id', data.id)
    expect(still).toHaveLength(1)
  })

  it('refuses to hold more stock than exists, whatever code tries it', async () => {
    const { error } = await serviceClient.from('inventory').update({ reserved: 999 }).eq('variant_id', v.B)
    expect(error).not.toBeNull()
    expect((await stockOf(v.B)).reserved).toBe(0)
  })
})

describe('what the storefront shows', () => {
  it('tells buyers in stock, out of stock and low stock, and never the numbers', async () => {
    const { data, error } = await anon
      .from('storefront_variants').select('id, in_stock, low_stock').eq('product_id', productId)
    expect(error).toBeNull()

    const byId = Object.fromEntries(data.map((row) => [row.id, row]))
    expect(byId[v.C]).toMatchObject({ in_stock: false, low_stock: false }) // all held
    expect(byId[v.D]).toMatchObject({ in_stock: false, low_stock: false }) // last unit taken
    expect(byId[v.E]).toMatchObject({ in_stock: true, low_stock: false })
    expect(byId[v.L]).toMatchObject({ in_stock: true, low_stock: true })
    expect(byId[v.X]).toBeUndefined() // inactive

    expect((await anon.from('storefront_variants').select('available')).error).not.toBeNull()
    expect((await anon.from('storefront_variants').select('on_hand')).error).not.toBeNull()
  })

  it('marks a product with no stock at all as out of stock', async () => {
    const { data } = await anon
      .from('storefront_products').select('slug, in_stock').in('slug', [slugs.main, slugs.empty])
    const bySlug = Object.fromEntries(data.map((row) => [row.slug, row.in_stock]))
    expect(bySlug[slugs.main]).toBe(true)
    expect(bySlug[slugs.empty]).toBe(false)
  })

  it('gives sellers a list of what is low or out of stock', async () => {
    const { data } = await seller.client
      .from('low_stock_items').select('variant_id, available').in('variant_id', [v.L, v.C, v.E])
    const ids = data.map((row) => row.variant_id)
    expect(ids).toContain(v.L)
    expect(ids).toContain(v.C)
    expect(ids).not.toContain(v.E)

    const asBuyer = await buyers[0].client.from('low_stock_items').select('variant_id').eq('variant_id', v.L)
    expect(asBuyer.data).toEqual([])
  })
})