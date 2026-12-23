import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ImageIcon, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { Button, buttonVariants } from '@/components/ui/button'
import Notice from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { PRODUCT_BUCKET, publicImageUrl } from '@/lib/storage'
import { formatBdt } from '@/lib/money'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'
import { useMyStore } from '@/features/seller/useMyStore'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'pending_review', label: 'In review' },
  { key: 'published', label: 'Published' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'archived', label: 'Archived' },
]

function priceText(variants) {
  const prices = variants.filter((v) => v.is_active).map((v) => v.sale_price_minor ?? v.price_minor)
  if (prices.length === 0) return 'No price yet'
  return `${prices.length > 1 ? 'From ' : ''}${formatBdt(Math.min(...prices))}`
}

export default function ProductsPage() {
  const { data: store, isLoading: storeLoading } = useMyStore()
  const [filter, setFilter] = useState('all')

  const { data: products = [], isLoading, error } = useQuery({
    queryKey: ['seller-products', store?.id],
    enabled: Boolean(store),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select(
          'id, title, status, updated_at, categories(name), product_variants(price_minor, sale_price_minor, is_active), product_images(path, sort_order)',
        )
        .eq('store_id', store.id)
        .order('updated_at', { ascending: false })
      if (error) throw error
      return data
    },
  })

  const counts = useMemo(() => {
    const result = { all: products.length }
    for (const p of products) result[p.status] = (result[p.status] ?? 0) + 1
    return result
  }, [products])

  const visible = filter === 'all' ? products : products.filter((p) => p.status === filter)

  if (storeLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (!store) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <PageHeader title="Products" />
        <Notice tone="info" title="Set up your store first">
          Products belong to a store. It only takes a name and an address.
        </Notice>
        <Link to="/seller/store" className={buttonVariants()}>Set up your store</Link>
      </div>
    )
  }

  const canAdd = store.status === 'active'

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader
        title="Products"
        description="Everything you sell. Products go live after our team approves them."
        actions={
          canAdd && (
            <Link to="/seller/products/new" className={buttonVariants()}>
              <Plus className="size-4" aria-hidden="true" />
              Add product
            </Link>
          )
        }
      />

      {!canAdd && (
        <Notice tone="danger" title="Your store is suspended">
          You can’t add or change products until it is reactivated.
        </Notice>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <Button
            key={f.key}
            type="button"
            size="sm"
            variant={filter === f.key ? 'default' : 'outline'}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {f.label} ({counts[f.key] ?? 0})
          </Button>
        ))}
      </div>

      {error && <Notice tone="danger" title="Couldn’t load your products">{error.message}</Notice>}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
          {products.length === 0
            ? 'No products yet. Add your first one.'
            : 'No products with this status.'}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card shadow-sm">
          {visible.map((p) => {
            const cover = [...p.product_images].sort((a, b) => a.sort_order - b.sort_order)[0]
            const image = cover ? publicImageUrl(PRODUCT_BUCKET, cover.path) : null
            return (
              <li key={p.id}>
                <Link
                  to={`/seller/products/${p.id}`}
                  className="flex items-center gap-4 px-4 py-3 hover:bg-secondary/50"
                >
                  <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted">
                    {image ? (
                      <img src={image} alt="" className="size-full object-cover" />
                    ) : (
                      <ImageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.categories?.name ?? 'No category'} · {priceText(p.product_variants)}
                    </p>
                  </div>
                  <StatusBadge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</StatusBadge>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}