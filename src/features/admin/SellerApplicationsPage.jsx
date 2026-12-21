import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'

const FILTERS = {
  pending: { label: 'Pending', statuses: ['submitted', 'under_review'], dot: 'bg-warning' },
  approved: { label: 'Approved', statuses: ['approved'], dot: 'bg-success' },
  rejected: { label: 'Rejected', statuses: ['rejected'], dot: 'bg-destructive' },
}

function ReviewCard({ application, onReviewed }) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isPending = ['submitted', 'under_review'].includes(application.status)

  async function review(decision, reasonText = null) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('admin_review_seller_application', {
      p_application_id: application.id,
      p_decision: decision,
      p_reason: reasonText,
    })
    setBusy(false)
    if (error) return setError(error.message)
    onReviewed()
  }

  return (
    <li className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{application.business_name}</h3>
          <p className="text-sm text-muted-foreground">
            {application.profiles?.full_name ?? 'Unnamed applicant'} ·{' '}
            {application.business_type === 'company' ? 'Registered company' : 'Individual'}
          </p>
        </div>
        <StatusBadge tone={STATUS_TONE[application.status]}>
          {STATUS_LABEL[application.status]}
        </StatusBadge>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Phone</dt>
          <dd>{application.contact_phone}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Trade license</dt>
          <dd>{application.trade_license_no ?? 'Not provided'}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Address</dt>
          <dd>{application.business_address}</dd>
        </div>
        {application.about && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">About</dt>
            <dd>{application.about}</dd>
          </div>
        )}
        {application.rejection_reason && (
          <div className="sm:col-span-2">
            <dt className="text-danger-foreground">Rejection reason</dt>
            <dd>{application.rejection_reason}</dd>
          </div>
        )}
      </dl>

      {isPending && (
        <div className="mt-4 space-y-3 border-t pt-4">
          {rejecting ? (
            <>
              <label htmlFor={`reason-${application.id}`} className="text-sm font-medium">
                Reason for rejection (the applicant will see this)
              </label>
              <textarea
                id={`reason-${application.id}`}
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
                  onClick={() => review('rejected', reason.trim())}
                >
                  Reject application
                </Button>
                <Button type="button" variant="ghost" onClick={() => setRejecting(false)}>
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={busy}
                className="bg-success-strong text-white hover:bg-success-strong/90"
                onClick={() => review('approved')}
              >
                Approve
              </Button>
              {application.status === 'submitted' && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  className="border-warning/60 text-warning-foreground hover:bg-warning/15"
                  onClick={() => review('under_review')}
                >
                  Mark as under review
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                className="border-destructive/40 text-danger-foreground hover:bg-destructive/10"
                onClick={() => setRejecting(true)}
              >
                Reject
              </Button>
            </div>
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

export default function SellerApplicationsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState('pending')

  const { data: applications = [], isLoading, error } = useQuery({
    queryKey: ['admin-seller-applications', filter],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('seller_profiles')
        .select('*, profiles!user_id(full_name)')
        .in('status', FILTERS[filter].statuses)
        .order('submitted_at', { ascending: true })
      if (error) throw error
      return data
    },
  })

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader title="Seller applications" description="Review new sellers before they can list products." />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Application status">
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
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {!isLoading && !error && applications.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No {FILTERS[filter].label.toLowerCase()} applications.
        </p>
      )}

      <ul className="space-y-4">
        {applications.map((a) => (
          <ReviewCard
            key={a.id}
            application={a}
            onReviewed={() => {
              queryClient.invalidateQueries({ queryKey: ['admin-seller-applications'] })
              queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
            }}
          />
        ))}
      </ul>
    </div>
  )
}