import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'


export function useCatalogOptions() {
  const query = useQuery({
    queryKey: ['catalog-options'],
    staleTime: 60_000,
    queryFn: async () => {
      const [categories, brands] = await Promise.all([
        supabase.from('categories').select('id, name, parent_id').order('sort_order').order('name'),
        supabase.from('brands').select('id, name').order('name'),
      ])
      if (categories.error) throw categories.error
      if (brands.error) throw brands.error
      return { categories: categories.data, brands: brands.data }
    },
  })

  const { categoryOptions, brandOptions } = useMemo(() => {
    const categories = query.data?.categories ?? []
    const byId = new Map(categories.map((c) => [c.id, c]))

    const labelFor = (category, depth = 0) => {
      const parent = byId.get(category.parent_id)
      if (!parent || depth > 5) return category.name
      return `${labelFor(parent, depth + 1)} › ${category.name}`
    }

    return {
      categoryOptions: categories
        .map((c) => ({ value: c.id, label: labelFor(c) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      brandOptions: (query.data?.brands ?? []).map((b) => ({ value: b.id, label: b.name })),
    }
  }, [query.data])

  return { categoryOptions, brandOptions, isLoading: query.isLoading, error: query.error }
}