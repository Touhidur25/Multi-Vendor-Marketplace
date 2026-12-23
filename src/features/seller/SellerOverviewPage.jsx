import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Circle, CircleCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { buttonVariants } from '@/components/ui/button'
import Notice from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'
import { useMyStore } from './useMyStore'

function checklistFor(store) {
  return [
    { label: 'Store name and address', done: true },
    { label: 'About your store', done: Boolean(store.description) },
    { label: 'Logo', done: Boolean(store.logo_path) },
    { label: 'Banner', done: Boolean(store.banner_path) },
    { label: 'Contact details', done: Boolean(store.contact_email || store.contact_phone) },
    { label: 'Shipping policy', done: Boolean(store.shipping_policy) },
    { label: 'Return policy', done: Boolean(store.return_policy) },
  ]
}

const PRODUCT_TILES = [
  { status: 'draft', label: 'Drafts', box: 'bg-muted' },
  { status: 'pending_review', label: 'In review', box: 'bg-warning/15' },
  { status: 'published', label: 'Published', box: 'bg-success/10' },
  { status: 'rejected', label: 'Rejected', box: 'bg-destructive/5' },
]

export default function SellerOverviewPage() {
  const { data: store, isLoading, error } = useMyStore()

  const { data: counts } = useQuery({
    queryKey: ['seller-product-counts', store?.id],
    enabled: Boolean(store),
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('status').eq('store_id', store.id)
      if (error) throw error
      return data.reduce((acc, p) => ({ ...acc, [p.status]: (acc[p.status] ?? 0) + 1 }), {})
    },
  })

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <Notice tone="danger" title="Couldn’t load your dashboard">{error.message}</Notice>
      </div>
    )
  }

  if (!store) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <PageHeader title="Seller dashboard" description="Welcome. Let’s open your shop." />
        <Notice tone="info" title="You don’t have a store yet">
          Create your store to get started. It only takes a name and an address.
        </Notice>
        <Link to="/seller/store" className={buttonVariants({ size: 'lg' })}>
          Set up your store
        </Link>
      </div>
    )
  }

  const items = checklistFor(store)
  const done = items.filter((i) => i.done).length
  const total = Object.values(counts ?? {}).reduce((sum, n) => sum + n, 0)

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader
        title={store.name}
        description={`/store/${store.slug}`}
        actions={<StatusBadge tone={STATUS_TONE[store.status]}>{STATUS_LABEL[store.status]}</StatusBadge>}
      />

      {store.status === 'suspended' && (
        <Notice tone="danger" title="Your store is suspended">
          Buyers can’t see it right now. Contact support to have it reviewed.
        </Notice>
      )}

      <section className="rounded-lg border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Products</h2>
            <p className="text-sm text-muted-foreground">
              {counts ? `${total} in total` : 'Loading…'}
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/seller/products" className={buttonVariants({ variant: 'outline' })}>
              Manage products
            </Link>
            {store.status === 'active' && (
              <Link to="/seller/products/new" className={buttonVariants()}>
                Add product
              </Link>
            )}
          </div>
        </div>

        <dl className="mt-5 grid gap-3 sm:grid-cols-4">
          {PRODUCT_TILES.map((t) => (
            <div key={t.status} className={`rounded-md p-4 ${t.box}`}>
              <dt className="text-sm text-muted-foreground">{t.label}</dt>
              <dd className="mt-1 text-2xl font-bold">{counts?.[t.status] ?? 0}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-lg border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Store profile</h2>
            <p className="text-sm text-muted-foreground">
              {done} of {items.length} done
            </p>
          </div>
          <Link to="/seller/store" className={buttonVariants({ variant: 'outline' })}>
            Edit store
          </Link>
        </div>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full bg-primary" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>

        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-sm">
              {item.done ? (
                <CircleCheck className="size-5 text-success" aria-hidden="true" />
              ) : (
                <Circle className="size-5 text-muted-foreground" aria-hidden="true" />
              )}
              <span className={item.done ? '' : 'text-muted-foreground'}>{item.label}</span>
              <span className="sr-only">{item.done ? 'done' : 'not done yet'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}