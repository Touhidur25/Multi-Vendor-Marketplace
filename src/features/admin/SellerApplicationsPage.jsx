import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'

const FILTERS = {
  pending: { label: 'Pending', statuses: ['submitted', 'under_review'] },
  approved: { label: 'Approved', statuses: ['approved'] },
  rejected: { label: 'Rejected', statuses: ['rejected'] },
}

const STATUS_STYLES = {
  submitted: 'bg-marigold/20 text-marigold-foreground',
  under_review: 'bg-marigold/20 text-marigold-foreground',
  approved: 'bg-secondary text-primary',
  rejected: 'bg-destructive/10 text-destructive',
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
    <li className="rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{application.business_name}</h3>
          <p className="text-sm text-muted-foreground">
            {application.profiles?.full_name ?? 'Unnamed applicant'} ·{' '}
            {application.business_type === 'company' ? 'Registered company' : 'Individual'}
          </p>
        </div>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[application.status]}`}>
          {application.status.replace('_', ' ')}
        </span>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Phone</dt><dd>{application.contact_phone}</dd></div>
        <div><dt className="text-muted-foreground">Trade license</dt><dd>{application.trade_license_no ?? 'Not provided'}</dd></div>
        <div className="sm:col-span-2"><dt className="text-muted-foreground">Address</dt><dd>{application.business_address}</dd></div>
        {application.about && (
          <div className="sm:col-span-2"><dt className="text-muted-foreground">About</dt><dd>{application.about}</dd></div>
        )}
        {application.rejection_reason && (
          <div className="sm:col-span-2"><dt className="text-muted-foreground">Rejection reason</dt><dd>{application.rejection_reason}</dd></div>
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
                <Button type="button" variant="destructive" disabled={busy || !reason.trim()}
                  onClick={() => review('rejected', reason.trim())}>
                  Reject application
                </Button>
                <Button type="button" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={busy} onClick={() => review('approved')}>Approve</Button>
              {application.status === 'submitted' && (
                <Button type="button" variant="outline" disabled={busy} onClick={() => review('under_review')}>
                  Mark as under review
                </Button>
              )}
              <Button type="button" variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
                Reject
              </Button>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      )}
    </li>
  )
}

export default function SellerApplicationsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState('pending')
  const queryKey = ['admin-seller-applications', filter]

  const { data: applications = [], isLoading, error } = useQuery({
    queryKey,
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
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Seller applications</h1>

      <div className="mt-4 flex gap-2" role="tablist" aria-label="Application status">
        {Object.entries(FILTERS).map(([key, { label }]) => (
          <Button key={key} type="button" role="tab" aria-selected={filter === key} size="sm"
            variant={filter === key ? 'default' : 'outline'} onClick={() => setFilter(key)}>
            {label}
          </Button>
        ))}
      </div>

      <div className="mt-6">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
        {!isLoading && !error && applications.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No {FILTERS[filter].label.toLowerCase()} applications.
          </p>
        )}
        <ul className="space-y-4">
          {applications.map((a) => (
            <ReviewCard key={a.id} application={a}
              onReviewed={() => queryClient.invalidateQueries({ queryKey: ['admin-seller-applications'] })} />
          ))}
        </ul>
      </div>
    </div>
  )
}