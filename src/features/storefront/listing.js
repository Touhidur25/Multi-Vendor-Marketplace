import { supabase } from '@/lib/supabase/client'
import { PAGE_SIZE, SORTS, cleanSearch } from '@/lib/storefront'

export const CARD_COLUMNS =
  'id, slug, title, store_slug, store_name, min_price_minor, compare_at_minor, on_sale, variant_count, cover_path, published_at'

export async function fetchListing({ q, categoryIds, storeId, sort = 'newest', minMinor, maxMinor, page = 1 }) {
  let query = supabase.from('storefront_products').select(CARD_COLUMNS, { count: 'exact' })

  const search = cleanSearch(q)
  if (search) query = query.or(`title.ilike.*${search}*,description.ilike.*${search}*`)
  if (categoryIds?.length) query = query.in('category_id', categoryIds)
  if (storeId) query = query.eq('store_id', storeId)
  if (minMinor != null) query = query.gte('min_price_minor', minMinor)
  if (maxMinor != null) query = query.lte('min_price_minor', maxMinor)

  const order = SORTS[sort] ?? SORTS.newest
  query = query.order(order.column, { ascending: order.ascending }).order('id')

  const from = (page - 1) * PAGE_SIZE
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1)

  // Asking for a page past the end
  if (error?.code === 'PGRST103') return { rows: [], total: 0, outOfRange: true }
  if (error) throw error
  return { rows: data, total: count ?? 0, outOfRange: false }
}
