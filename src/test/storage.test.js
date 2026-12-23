// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { serviceClient, createTestUser, deleteTestUser } from './helpers/testUsers'

const BUCKET = 'category-images'

// A valid 1x1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

let admin, buyer
let path

const publicUrl = (p) => serviceClient.storage.from(BUCKET).getPublicUrl(p).data.publicUrl

// Asks the Storage API directly. The public URL goes through a CDN cache, which can keep
// serving a file for a while after it was deleted, so it can't prove a delete.
async function objectExists(p) {
  const { data, error } = await serviceClient.storage.from(BUCKET).download(p)
  return !error && Boolean(data)
}

beforeAll(async () => {
  admin = await createTestUser('admin') // verified authenticator (aal2) automatically
  buyer = await createTestUser('buyer')

  const { error } = await serviceClient
    .from('user_roles').insert({ user_id: admin.id, role: 'admin' })
  if (error) throw error

  path = `test/${randomUUID()}.png`
})

afterAll(async () => {
  await serviceClient.storage.from(BUCKET).remove([path])
  for (const u of [admin, buyer]) if (u) await deleteTestUser(u.id)
})

describe('category-images bucket', () => {
  it('lets an admin upload an image that anyone can then open', async () => {
    const { error } = await admin.client.storage
      .from(BUCKET)
      .upload(path, PNG, { contentType: 'image/png' })
    expect(error).toBeNull()

    const res = await fetch(publicUrl(path))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('image/png')
  })

  it('blocks a buyer from uploading', async () => {
    const { error } = await buyer.client.storage
      .from(BUCKET)
      .upload(`test/${randomUUID()}.png`, PNG, { contentType: 'image/png' })
    expect(error).not.toBeNull()
  })

  it('rejects files that are not images', async () => {
    const { error } = await admin.client.storage
      .from(BUCKET)
      .upload(`test/${randomUUID()}.txt`, Buffer.from('not an image'), { contentType: 'text/plain' })
    expect(error).not.toBeNull()
  })

  it('does not let a buyer delete an image', async () => {
    const { data } = await buyer.client.storage.from(BUCKET).remove([path])
    expect(data ?? []).toEqual([])

    expect(await objectExists(path)).toBe(true)
  })

  it('lets an admin delete an image', async () => {
    const { data, error } = await admin.client.storage.from(BUCKET).remove([path])
    expect(error).toBeNull()
    expect(data).toHaveLength(1)

    expect(await objectExists(path)).toBe(false)
  })
})