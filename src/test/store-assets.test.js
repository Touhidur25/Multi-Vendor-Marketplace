// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, createTestUser, deleteTestUser } from './helpers/testUsers'

const BUCKET = 'store-public-assets'
const tag = randomUUID().slice(0, 8)

// A valid 1x1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

let seller, otherSeller, buyer
let storeId, otherStoreId
const uploaded = []

const publicUrl = (p) => serviceClient.storage.from(BUCKET).getPublicUrl(p).data.publicUrl
const upload = (client, path, body = PNG, contentType = 'image/png') =>
  client.storage.from(BUCKET).upload(path, body, { contentType })

// Asks the Storage API directly. The public URL goes through a CDN cache, which can keep
// serving a file for a while after it was deleted, so it can't prove a delete.
async function objectExists(p) {
  const { data, error } = await serviceClient.storage.from(BUCKET).download(p)
  return !error && Boolean(data)
}

async function createStore(owner, suffix) {
  const { data, error } = await serviceClient
    .from('stores')
    .insert({ owner_id: owner.id, name: `Assets store ${suffix}`, slug: `assets-${suffix}-${tag}` })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

beforeAll(async () => {
  seller = await createTestUser('seller')
  otherSeller = await createTestUser('seller2')
  buyer = await createTestUser('buyer')

  for (const u of [seller, otherSeller]) {
    const { error } = await serviceClient.from('user_roles').insert({ user_id: u.id, role: 'seller' })
    if (error) throw error
  }

  storeId = await createStore(seller, 'a')
  otherStoreId = await createStore(otherSeller, 'b')
})

afterAll(async () => {
  if (uploaded.length) await serviceClient.storage.from(BUCKET).remove(uploaded)
  await serviceClient.from('stores').delete().like('slug', `%${tag}%`)
  for (const u of [seller, otherSeller, buyer]) if (u) await deleteTestUser(u.id)
})

describe('store-public-assets bucket', () => {
  it('lets a seller upload into their own store folder, and anyone can open it', async () => {
    const path = `${storeId}/${randomUUID()}.png`
    const { error } = await upload(seller.client, path)
    expect(error).toBeNull()
    uploaded.push(path)

    const res = await fetch(publicUrl(path))
    expect(res.status).toBe(200)
  })

  it('blocks a seller from writing into another store’s folder', async () => {
    const { error } = await upload(seller.client, `${otherStoreId}/${randomUUID()}.png`)
    expect(error).not.toBeNull()
  })

  it('blocks uploads outside a store folder', async () => {
    const loose = await upload(seller.client, `loose-${randomUUID()}.png`)
    expect(loose.error).not.toBeNull()

    const randomFolder = await upload(seller.client, `${randomUUID()}/${randomUUID()}.png`)
    expect(randomFolder.error).not.toBeNull()
  })

  it('blocks a buyer from uploading anywhere', async () => {
    const { error } = await upload(buyer.client, `${storeId}/${randomUUID()}.png`)
    expect(error).not.toBeNull()
  })

  it('rejects files that are not images', async () => {
    const { error } = await upload(
      seller.client,
      `${storeId}/${randomUUID()}.txt`,
      Buffer.from('not an image'),
      'text/plain',
    )
    expect(error).not.toBeNull()
  })

  it('does not let another seller delete the file, but the owner can', async () => {
    const path = uploaded[0]

    const { data: denied } = await otherSeller.client.storage.from(BUCKET).remove([path])
    expect(denied ?? []).toEqual([])
    expect(await objectExists(path)).toBe(true)

    const { data: removed, error } = await seller.client.storage.from(BUCKET).remove([path])
    expect(error).toBeNull()
    expect(removed).toHaveLength(1)
    expect(await objectExists(path)).toBe(false)
  })
})