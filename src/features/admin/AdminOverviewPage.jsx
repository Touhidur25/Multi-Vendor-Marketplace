import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { MODULES } from './modules'

function StatCard({ label, value, note, loading }) {
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <p className="text-sm text-muted-foreground">{label}</p>
      {loading ? (
        <Skeleton className="mt-2 h-9 w-16" />
      ) : (
        <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
      )}
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

export default function AdminOverviewPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-stats'],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_dashboard_stats')
      if (error) throw error
      return data
    },
  })

  const apps = data?.applications
  const pending = apps ? apps.submitted + apps.under_review : 0
  const decided = apps ? pending + apps.approved + apps.rejected : 0

  const bars = apps
    ? [
        { label: 'Pending', value: pending, className: 'bg-warning' },
        { label: 'Approved', value: apps.approved, className: 'bg-success' },
        { label: 'Rejected', value: apps.rejected, className: 'bg-destructive' },
      ]
    : []

  const products = data?.products
  const stores = data?.stores
  const waitingProducts = products?.pending_review ?? 0

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8">
      <PageHeader title="Overview" description="A snapshot of accounts, sellers and the catalog." />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}

      <section aria-label="Accounts">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            loading={isLoading}
            label="Total accounts"
            value={data?.users.total}
            note={data ? `${data.users.new_last_7_days} joined in the last 7 days` : undefined}
          />
          <StatCard
            loading={isLoading}
            label="Buyers"
            value={data?.roles.buyers}
            note="Every account can shop, including sellers"
          />
          <StatCard loading={isLoading} label="Sellers" value={data?.roles.sellers} note="Approved sellers" />
          <StatCard
            loading={isLoading}
            label="Admins"
            value={data?.roles.admins}
            note={data ? `${data.users.suspended} suspended account(s)` : undefined}
          />
        </div>
      </section>

      <section aria-label="Catalog">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Catalog</h2>
          {waitingProducts > 0 && (
            <Link
              to="/admin/products"
              className="rounded-md bg-warning px-3 py-1.5 text-sm font-medium text-warning-foreground hover:bg-warning/90"
            >
              {waitingProducts} product{waitingProducts === 1 ? '' : 's'} waiting for review
            </Link>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            loading={isLoading}
            label="Stores"
            value={stores?.total}
            note={stores ? `${stores.active} active, ${stores.suspended} suspended` : undefined}
          />
          <StatCard
            loading={isLoading}
            label="Published products"
            value={products?.published}
            note="Visible to buyers"
          />
          <StatCard
            loading={isLoading}
            label="Waiting for review"
            value={products?.pending_review}
            note="Submitted by sellers"
          />
          <StatCard
            loading={isLoading}
            label="Rejected products"
            value={products?.rejected}
            note={products ? `${products.draft} drafts, ${products.archived} archived` : undefined}
          />
        </div>
      </section>

      <section aria-label="Seller applications" className="rounded-lg border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Seller applications</h2>
            <p className="text-sm text-muted-foreground">
              {isLoading ? 'Loading…' : `${decided} submitted in total`}
            </p>
          </div>
          {pending > 0 && (
            <Link
              to="/admin/seller-applications"
              className="rounded-md bg-warning px-3 py-1.5 text-sm font-medium text-warning-foreground hover:bg-warning/90"
            >
              {pending} waiting for review
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : decided === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">No applications have been submitted yet.</p>
        ) : (
          <>
            <div
              className="mt-6 flex h-3 overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`Pending ${pending}, approved ${apps.approved}, rejected ${apps.rejected}`}
            >
              {bars.map((b) => (
                <div key={b.label} className={b.className} style={{ width: `${(b.value / decided) * 100}%` }} />
              ))}
            </div>
            <dl className="mt-4 grid gap-4 sm:grid-cols-3">
              {bars.map((b) => (
                <div key={b.label} className="flex items-center gap-3">
                  <span className={`size-3 rounded-full ${b.className}`} aria-hidden="true" />
                  <div>
                    <dt className="text-sm text-muted-foreground">{b.label}</dt>
                    <dd className="text-xl font-semibold">{b.value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            {apps.draft > 0 && (
              <p className="mt-4 text-xs text-muted-foreground">
                {apps.draft} more saved as draft, not submitted yet.
              </p>
            )}
          </>
        )}
      </section>

      <section aria-label="Platform modules">
        <h2 className="mb-4 text-lg font-semibold">Platform modules</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m) => (
            <li key={m.name} className="flex flex-col justify-between rounded-lg border bg-card p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-medium">{m.name}</h3>
                  <StatusBadge tone={m.live ? 'success' : 'neutral'}>{m.live ? 'Live' : 'Planned'}</StatusBadge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{m.text}</p>
              </div>
              {m.live && m.to && (
                <Link to={m.to} className="mt-4 text-sm font-medium text-primary hover:underline">
                  Open
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}