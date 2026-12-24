import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

const EMPTY = []

// Active categories only: the database hides the rest from buyers
export function useCategories() {
  const query = useQuery({
    queryKey: ['storefront-categories'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, slug, parent_id, image_path, sort_order')
        .order('sort_order')
        .order('name')
      if (error) throw error
      return data
    },
  })

  return { categories: query.data ?? EMPTY, isLoading: query.isLoading, error: query.error }
}