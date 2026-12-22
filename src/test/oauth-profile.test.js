// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, it, expect, afterAll } from 'vitest'
import { serviceClient, deleteTestUser } from './helpers/testUsers'

const created = []

async function profileFor(metadata) {
  const { data, error } = await serviceClient.auth.admin.createUser({
    email: `meta-${randomUUID().slice(0, 8)}@example.com`,
    password: `Pw-${randomUUID()}`,
    email_confirm: true,
    user_metadata: metadata,
  })
  if (error) throw error
  created.push(data.user.id)

  const { data: profile } = await serviceClient
    .from('profiles').select('full_name').eq('id', data.user.id).single()
  return profile
}

afterAll(async () => {
  for (const id of created) await deleteTestUser(id)
})

describe('profile name from sign-up metadata', () => {
  it('uses full_name from email sign-up', async () => {
    const profile = await profileFor({ full_name: 'Email Person' })
    expect(profile.full_name).toBe('Email Person')
  })

  it('falls back to name, which is what Google sends', async () => {
    const profile = await profileFor({ name: 'Google Person' })
    expect(profile.full_name).toBe('Google Person')
  })

  it('prefers full_name when both are present', async () => {
    const profile = await profileFor({ full_name: 'Chosen', name: 'Other' })
    expect(profile.full_name).toBe('Chosen')
  })

  it('leaves the name empty when none is given', async () => {
    const profile = await profileFor({})
    expect(profile.full_name).toBeNull()
  })
})