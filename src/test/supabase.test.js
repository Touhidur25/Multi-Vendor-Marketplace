import { describe, it, expect } from 'vitest'
import { supabase } from '@/lib/supabase/client'

describe('supabase connection', () => {
  it('queries platform_settings: RLS gives empty list, no error', async () => {
    const { data, error } = await supabase.from('platform_settings').select('*')
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})