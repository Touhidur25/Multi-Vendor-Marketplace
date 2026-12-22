import { Link } from 'react-router-dom'
import { Circle, CircleCheck } from 'lucide-react'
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

export default function SellerOverviewPage() {
  const { data: store, isLoading, error } = useMyStore()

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

      <Notice tone="info" title="Products are coming next">
        Listing products is the next step we’re building. You’ll add and manage them from here.
      </Notice>
    </div>
  )
}