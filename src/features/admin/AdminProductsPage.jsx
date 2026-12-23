import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { PRODUCT_BUCKET, publicImageUrl } from '@/lib/storage'
import { formatBdt } from '@/lib/money'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'

const FILTERS = {
  pending: { label: 'Pending review', statuses: ['pending_review'], dot: 'bg-warning' },
  published: { label: 'Published', statuses: ['published'], dot: 'bg-success' },
  rejected: { label: 'Rejected', statuses: ['rejected'], dot: 'bg-destructive' },
}

function ProductReviewCard({ product, onChanged }) {
  const [mode, setMode] = useState(null) // null | 'reject' | 'takedown'
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const images = [...product.product_images].sort((a, b) => a.sort_order - b.sort_order)
  const variants = [...product.product_variants].sort((a, b) => a.sort_order - b.sort_order)

  async function run(fn, args) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc(fn, { p_product_id: product.id, ...args })
    setBusy(false)
    if (error) return setError(error.message)
    onChanged()
  }

  const submitReason = () => {
    const text = reason.trim()
    if (mode === 'reject') {
      return run('admin_review_product', { p_decision: 'rejected', p_reason: text })
    }
    return run('admin_unpublish_product', { p_reason: text })
  }

  return (
    <li className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">{product.title}</h3>
          <p className="text-sm text-muted-foreground">
            {product.stores?.name ?? 'Unknown store'} ·{' '}
            {product.stores?.profiles?.full_name ?? 'Unnamed seller'}
          </p>
          <p className="text-sm text-muted-foreground">
            {product.categories?.name ?? 'No category'}
            {product.brands?.name ? ` · ${product.brands.name}` : ''}
          </p>
        </div>
        <StatusBadge tone={STATUS_TONE[product.status]}>{STATUS_LABEL[product.status]}</StatusBadge>
      </div>

      {images.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {images.map((img, i) => {
            const url = publicImageUrl(PRODUCT_BUCKET, img.path)
            return (
              <li key={img.id}>
                <a href={url} target="_blank" rel="noreferrer" className="block">
                  <img
                    src={url}
                    alt={img.alt_text ?? `${product.title}, image ${i + 1}`}
                    className="size-20 rounded-md border object-cover"
                  />
                </a>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-danger-foreground">This product has no images.</p>
      )}

      {product.description && (
        <p className="mt-4 whitespace-pre-line text-sm">{product.description}</p>
      )}

      <div className="mt-4 overflow-x-auto rounded-md border">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Variant</th>
              <th scope="col" className="px-3 py-2 font-medium">SKU</th>
              <th scope="col" className="px-3 py-2 font-medium">Price</th>
              <th scope="col" className="px-3 py-2 font-medium">State</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v.id} className="border-b last:border-0">
                <td className="px-3 py-2">
                  {v.title}
                  {Object.keys(v.attributes ?? {}).length > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      {Object.entries(v.attributes).map(([k, val]) => `${k}: ${val}`).join(' · ')}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{v.sku}</td>
                <td className="px-3 py-2">
                  {v.sale_price_minor != null ? (
                    <>
                      <span className="font-medium">{formatBdt(v.sale_price_minor)}</span>{' '}
                      <span className="text-muted-foreground line-through">{formatBdt(v.price_minor)}</span>
                    </>
                  ) : (
                    <span className="font-medium">{formatBdt(v.price_minor)}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <StatusBadge tone={v.is_active ? 'success' : 'neutral'}>
                    {v.is_active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </td>
              </tr>
            ))}
            {variants.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-3 text-danger-foreground">No variants.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        /{product.slug}
        {product.submitted_at && ` · submitted ${new Date(product.submitted_at).toLocaleDateString()}`}
      </p>

      {product.status === 'rejected' && product.rejection_reason && (
        <p className="mt-3 text-sm">
          <span className="font-medium text-danger-foreground">Reason: </span>
          {product.rejection_reason}
        </p>
      )}

      {['pending_review', 'published'].includes(product.status) && (
        <div className="mt-4 space-y-3 border-t pt-4">
          {mode ? (
            <>
              <label htmlFor={`reason-${product.id}`} className="text-sm font-medium">
                {mode === 'reject' ? 'Reason for rejection' : 'Reason for taking it down'} (the seller will see this)
              </label>
              <textarea
                id={`reason-${product.id}`}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy || !reason.trim()}
                  onClick={submitReason}
                >
                  {mode === 'reject' ? 'Reject product' : 'Take down'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setMode(null)
                    setReason('')
                  }}
                >
                  Cancel
                </Button>
              </div>
            </>
          ) : product.status === 'pending_review' ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={busy}
                className="bg-success-strong text-white hover:bg-success-strong/90"
                onClick={() => run('admin_review_product', { p_decision: 'published' })}
              >
                Publish
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                className="border-destructive/40 text-danger-foreground hover:bg-destructive/10"
                onClick={() => setMode('reject')}
              >
                Reject
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="border-destructive/40 text-danger-foreground hover:bg-destructive/10"
              onClick={() => setMode('takedown')}
            >
              Take down
            </Button>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  )
}

export default function AdminProductsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState('pending')

  const { data: products = [], isLoading, error } = useQuery({
    queryKey: ['admin-products', filter],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select(
          '*, stores(name, slug, profiles!owner_id(full_name)), categories(name), brands(name), product_variants(*), product_images(*)',
        )
        .in('status', FILTERS[filter].statuses)
        .order(filter === 'pending' ? 'submitted_at' : 'updated_at', { ascending: filter === 'pending' })
        .limit(100)
      if (error) throw error
      return data
    },
  })

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader
        title="Products"
        description="Review products before they go live. Oldest submissions come first."
      />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Product status">
        {Object.entries(FILTERS).map(([key, { label, dot }]) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={filter === key ? 'default' : 'outline'}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
            {label}
          </Button>
        ))}
      </div>

      {isLoading && (
        <div className="space-y-4">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {!isLoading && !error && products.length === 0 && (
        <p className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
          No {FILTERS[filter].label.toLowerCase()} products.
        </p>
      )}

      <ul className="space-y-4">
        {products.map((p) => (
          <ProductReviewCard
            key={p.id}
            product={p}
            onChanged={() => {
              queryClient.invalidateQueries({ queryKey: ['admin-products'] })
              queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
            }}
          />
        ))}
      </ul>
    </div>
  )
}