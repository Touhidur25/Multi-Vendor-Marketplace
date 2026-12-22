// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, newAnonClient, createTestUser, deleteTestUser } from './helpers/testUsers'

const tag = randomUUID().slice(0, 8)
const anon = newAnonClient()
const BUCKET = 'product-images'

// A valid 1x1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

let admin, seller, otherSeller, buyer
let storeId, otherStoreId, categoryId
let productId, otherProductId
const uploaded = []

async function makeStore(owner, suffix) {
  const { data, error } = await serviceClient
    .from('stores')
    .insert({ owner_id: owner.id, name: `Product store ${suffix}`, slug: `prod-${suffix}-${tag}` })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

const productInput = (overrides = {}) => ({
  store_id: storeId,
  category_id: categoryId,
  title: 'Test phone',
  slug: `test-phone-${tag}`,
  description: 'A test product',
  ...overrides,
})

const variantInput = (overrides = {}) => ({
  product_id: productId,
  sku: `SKU-${tag}`,
  title: 'Default',
  price_minor: 150000, // 1,500.00 BDT
  ...overrides,
})

const imagePath = () => `${storeId}/${randomUUID()}.png`

beforeAll(async () => {
  admin = await createTestUser('admin') // verified authenticator (aal2) automatically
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

  storeId = await makeStore(seller, 'a')
  otherStoreId = await makeStore(otherSeller, 'b')

  const { data, error } = await serviceClient
    .from('categories')
    .insert({ name: 'Product test category', slug: `product-cat-${tag}` })
    .select('id')
    .single()
  if (error) throw error
  categoryId = data.id
})

afterAll(async () => {
  if (uploaded.length) await serviceClient.storage.from(BUCKET).remove(uploaded)
  // products first (variants and images go with them), then stores, then the rest
  await serviceClient.from('products').delete().like('slug', `%${tag}%`)
  await serviceClient.from('stores').delete().like('slug', `%${tag}%`)
  await serviceClient.from('categories').delete().like('slug', `%${tag}%`)
  for (const u of [admin, seller, otherSeller, buyer]) if (u) await deleteTestUser(u.id)
})

describe('creating products', () => {
  it('lets a seller create a draft product in their own store', async () => {
    const { data, error } = await seller.client
      .from('products').insert(productInput()).select('id, status').single()
    expect(error).toBeNull()
    expect(data.status).toBe('draft')
    productId = data.id
  })

  it('blocks creating a product in another seller’s store', async () => {
    const { error } = await seller.client
      .from('products')
      .insert(productInput({ store_id: otherStoreId, slug: `stolen-${tag}` }))
    expect(error).not.toBeNull()
  })

  it('blocks buyers from creating products', async () => {
    const { error } = await buyer.client
      .from('products').insert(productInput({ slug: `buyer-${tag}` }))
    expect(error).not.toBeNull()
  })

  it('does not let a seller choose or change the status', async () => {
    const insert = await seller.client
      .from('products').insert(productInput({ slug: `sneaky-${tag}`, status: 'published' }))
    expect(insert.error).not.toBeNull()

    const update = await seller.client
      .from('products').update({ status: 'published' }).eq('id', productId)
    expect(update.error).not.toBeNull()
  })
})

describe('variants and money', () => {
  it('stores the price as integer minor units in BDT, in the product’s store', async () => {
    const { data, error } = await seller.client
      .from('product_variants').insert(variantInput())
      .select('price_minor, currency, store_id').single()
    expect(error).toBeNull()
    expect(data.price_minor).toBe(150000)
    expect(data.currency).toBe('BDT')
    expect(data.store_id).toBe(storeId)
  })

  it('rejects a sale price that is not lower than the price, and negative prices', async () => {
    const sale = await seller.client
      .from('product_variants')
      .insert(variantInput({ sku: `SALE-${tag}`, price_minor: 1000, sale_price_minor: 1000 }))
    expect(sale.error).not.toBeNull()

    const negative = await seller.client
      .from('product_variants')
      .insert(variantInput({ sku: `NEG-${tag}`, price_minor: -1 }))
    expect(negative.error).not.toBeNull()
  })

  it('keeps SKUs unique inside a store, but not across stores', async () => {
    const duplicate = await seller.client
      .from('product_variants').insert(variantInput({ sku: `sku-${tag}` })) // same SKU, different case
    expect(duplicate.error).not.toBeNull()

    const { data: other, error: productError } = await otherSeller.client
      .from('products')
      .insert({ store_id: otherStoreId, category_id: categoryId, title: 'Other product', slug: `other-${tag}` })
      .select('id').single()
    expect(productError).toBeNull()
    otherProductId = other.id

    const sameSkuElsewhere = await otherSeller.client
      .from('product_variants').insert(variantInput({ product_id: otherProductId }))
    expect(sameSkuElsewhere.error).toBeNull()
  })
})

describe('review and visibility', () => {
  it('cannot be submitted without an image', async () => {
    const { error } = await seller.client.rpc('submit_product_for_review', { p_product_id: productId })
    expect(error).not.toBeNull()
  })

  it('only accepts image files from the product’s own store folder', async () => {
    const outside = await seller.client
      .from('product_images').insert({ product_id: productId, path: `${otherStoreId}/${randomUUID()}.png` })
    expect(outside.error).not.toBeNull()

    const inside = await seller.client
      .from('product_images').insert({ product_id: productId, path: imagePath(), alt_text: 'Front' })
    expect(inside.error).toBeNull()
  })

  it('locks the product while it is in review', async () => {
    const { error } = await seller.client.rpc('submit_product_for_review', { p_product_id: productId })
    expect(error).toBeNull()

    const { data: edited } = await seller.client
      .from('products').update({ title: 'Changed in review' }).eq('id', productId).select()
    expect(edited).toEqual([])

    const { data } = await serviceClient.from('products').select('status, title').eq('id', productId).single()
    expect(data.status).toBe('pending_review')
    expect(data.title).toBe('Test phone')
  })

  it('hides an unapproved product from everyone except its owner and admins', async () => {
    const publicRows = await anon.from('products').select('id').like('slug', `%${tag}%`)
    expect(publicRows.data).toEqual([])

    for (const user of [buyer, otherSeller]) {
      const { data } = await user.client.from('products').select('id').eq('id', productId)
      expect(data).toEqual([])
    }

    const owner = await seller.client.from('products').select('id').eq('id', productId)
    expect(owner.data).toHaveLength(1)
    const asAdmin = await admin.client.from('products').select('id').eq('id', productId)
    expect(asAdmin.data).toHaveLength(1)
  })

  it('only lets admins review, and a rejection needs a reason', async () => {
    const notAdmin = await seller.client.rpc('admin_review_product', {
      p_product_id: productId,
      p_decision: 'published',
    })
    expect(notAdmin.error).not.toBeNull()

    const noReason = await admin.client.rpc('admin_review_product', {
      p_product_id: productId,
      p_decision: 'rejected',
    })
    expect(noReason.error).not.toBeNull()
  })

  it('shows the product, its variants and images to everyone once an admin publishes it', async () => {
    const { error } = await admin.client.rpc('admin_review_product', {
      p_product_id: productId,
      p_decision: 'published',
    })
    expect(error).toBeNull()

    const product = await anon.from('products').select('id, status').eq('id', productId)
    expect(product.data).toEqual([{ id: productId, status: 'published' }])

    const variants = await anon.from('product_variants').select('id').eq('product_id', productId)
    expect(variants.data).toHaveLength(1)

    const images = await anon.from('product_images').select('id').eq('product_id', productId)
    expect(images.data).toHaveLength(1)
  })

  it('lets the seller change the price of a published product, but not its title', async () => {
    const price = await seller.client
      .from('product_variants')
      .update({ price_minor: 120000 })
      .eq('product_id', productId)
      .eq('sku', `SKU-${tag}`)
      .select('price_minor')
    expect(price.error).toBeNull()
    expect(price.data).toEqual([{ price_minor: 120000 }])

    const title = await seller.client
      .from('products').update({ title: 'Sneaky rename' }).eq('id', productId).select()
    expect(title.data).toEqual([])
  })

  it('hides a product again when the seller withdraws it', async () => {
    const { error } = await seller.client.rpc('withdraw_product', { p_product_id: productId })
    expect(error).toBeNull()

    const { data } = await anon.from('products').select('id').eq('id', productId)
    expect(data).toEqual([])
  })

  it('supports rejection with a reason, then editing and resubmitting', async () => {
    await seller.client.rpc('submit_product_for_review', { p_product_id: productId })

    const rejected = await admin.client.rpc('admin_review_product', {
      p_product_id: productId,
      p_decision: 'rejected',
      p_reason: 'Photos are blurry',
    })
    expect(rejected.error).toBeNull()

    const { data } = await seller.client
      .from('products').select('status, rejection_reason').eq('id', productId).single()
    expect(data).toEqual({ status: 'rejected', rejection_reason: 'Photos are blurry' })

    const edit = await seller.client
      .from('products').update({ title: 'Test phone v2' }).eq('id', productId).select('title')
    expect(edit.data).toEqual([{ title: 'Test phone v2' }])

    const resubmit = await seller.client.rpc('submit_product_for_review', { p_product_id: productId })
    expect(resubmit.error).toBeNull()

    const publish = await admin.client.rpc('admin_review_product', {
      p_product_id: productId,
      p_decision: 'published',
    })
    expect(publish.error).toBeNull()
  })
})

describe('limits and archive', () => {
  it('allows at most 8 images per product', async () => {
    const { data: draft, error } = await seller.client
      .from('products')
      .insert(productInput({ slug: `limit-${tag}`, title: 'Image limit product' }))
      .select('id').single()
    expect(error).toBeNull()

    for (let i = 0; i < 8; i += 1) {
      const res = await seller.client
        .from('product_images').insert({ product_id: draft.id, path: imagePath(), sort_order: i })
      expect(res.error).toBeNull()
    }

    const ninth = await seller.client
      .from('product_images').insert({ product_id: draft.id, path: imagePath(), sort_order: 8 })
    expect(ninth.error).not.toBeNull()

    const archive = await seller.client.rpc('set_product_archived', { p_product_id: draft.id, p_archived: true })
    expect(archive.error).toBeNull()
    const archived = await serviceClient.from('products').select('status').eq('id', draft.id).single()
    expect(archived.data.status).toBe('archived')

    const restore = await seller.client.rpc('set_product_archived', { p_product_id: draft.id, p_archived: false })
    expect(restore.error).toBeNull()
    const restored = await serviceClient.from('products').select('status').eq('id', draft.id).single()
    expect(restored.data.status).toBe('draft')
  })

  it('does not let another seller touch a product they do not own', async () => {
    const withdraw = await otherSeller.client.rpc('withdraw_product', { p_product_id: productId })
    expect(withdraw.error).not.toBeNull()

    const update = await otherSeller.client
      .from('product_variants').update({ price_minor: 1 }).eq('product_id', productId).select()
    expect(update.data).toEqual([])
  })
})

describe('product-images bucket', () => {
  it('lets a seller upload to their own store folder, and anyone can open the file', async () => {
    const path = imagePath()
    const { error } = await seller.client.storage.from(BUCKET).upload(path, PNG, { contentType: 'image/png' })
    expect(error).toBeNull()
    uploaded.push(path)

    const url = serviceClient.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
    expect((await fetch(url)).status).toBe(200)
  })

  it('blocks uploads into another store’s folder and from buyers', async () => {
    const other = await seller.client.storage
      .from(BUCKET)
      .upload(`${otherStoreId}/${randomUUID()}.png`, PNG, { contentType: 'image/png' })
    expect(other.error).not.toBeNull()

    const asBuyer = await buyer.client.storage
      .from(BUCKET)
      .upload(`${storeId}/${randomUUID()}.png`, PNG, { contentType: 'image/png' })
    expect(asBuyer.error).not.toBeNull()
  })
})

describe('suspended stores', () => {
  it('hides published products and blocks new ones while the store is suspended', async () => {
    const before = await anon.from('products').select('id').eq('id', productId)
    expect(before.data).toHaveLength(1)

    const suspend = await admin.client.rpc('admin_set_store_status', {
      p_store_id: storeId,
      p_status: 'suspended',
    })
    expect(suspend.error).toBeNull()

    const after = await anon.from('products').select('id').eq('id', productId)
    expect(after.data).toEqual([])

    const create = await seller.client
      .from('products').insert(productInput({ slug: `blocked-${tag}` }))
    expect(create.error).not.toBeNull()
  })
})