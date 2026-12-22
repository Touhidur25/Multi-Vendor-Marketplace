import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/features/auth/useAuth'

// The seller's current (not closed) store, or null if they haven't opened one yet
export function useMyStore() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = ['my-store', user.id]

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('owner_id', user.id)
        .neq('status', 'closed')
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  return { ...query, refresh: () => queryClient.invalidateQueries({ queryKey }) }
}