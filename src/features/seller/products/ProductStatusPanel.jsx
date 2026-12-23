import { useState } from 'react'
import { Circle, CircleCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import Notice from '@/components/Notice'
import StatusBadge from '@/components/StatusBadge'
import { PRODUCT_BUCKET, removeImage } from '@/lib/storage'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'

export default function ProductStatusPanel({ product, variants, images, storeActive, onChanged, onDeleted }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { status } = product

  const readiness = [
    { label: 'A category is chosen', done: Boolean(product.category_id) },
    { label: 'At least one image', done: images.length > 0 },
    { label: 'An active variant with a price', done: variants.some((v) => v.is_active && v.price_minor > 0) },
  ]
  const ready = readiness.every((r) => r.done)

  async function call(fn, args = {}) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc(fn, { p_product_id: product.id, ...args })
    setBusy(false)
    if (error) return setError(error.message)
    onChanged()
  }

  async function deleteDraft() {
    if (!window.confirm('Delete this draft? This can’t be undone.')) return
    setBusy(true)
    setError('')
    const paths = images.map((i) => i.path)
    const { error } = await supabase.from('products').delete().eq('id', product.id)
    if (error) {
      setBusy(false)
      return setError(error.message)
    }
    await Promise.all(paths.map((p) => removeImage(PRODUCT_BUCKET, p)))
    setBusy(false)
    onDeleted()
  }

  return (
    <section className="space-y-4 rounded-lg border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Status</h2>
        <StatusBadge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusBadge>
      </div>

      {!storeActive && (
        <Notice tone="danger" title="Your store is suspended">
          You can’t change products until it is reactivated.
        </Notice>
      )}

      {status === 'pending_review' && (
        <Notice tone="warning" title="Waiting for review">
          Our team will publish it once it is approved. Withdraw it if you need to make changes.
        </Notice>
      )}
      {status === 'published' && (
        <Notice tone="success" title="This product is live">
          Buyers can see it. To change its details, withdraw it, edit, then submit again.
        </Notice>
      )}
      {status === 'rejected' && (
        <Notice tone="danger" title="Not approved">
          {product.rejection_reason}
        </Notice>
      )}
      {status === 'archived' && (
        <Notice tone="info" title="Archived">
          Hidden from buyers. Restore it to edit and submit again.
        </Notice>
      )}

      {['draft', 'rejected'].includes(status) && (
        <>
          <ul className="space-y-2 text-sm">
            {readiness.map((r) => (
              <li key={r.label} className="flex items-center gap-2">
                {r.done ? (
                  <CircleCheck className="size-5 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="size-5 text-muted-foreground" aria-hidden="true" />
                )}
                <span className={r.done ? '' : 'text-muted-foreground'}>{r.label}</span>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            className="w-full"
            disabled={busy || !ready || !storeActive}
            onClick={() => call('submit_product_for_review')}
          >
            {status === 'rejected' ? 'Resubmit for review' : 'Submit for review'}
          </Button>
        </>
      )}

      <div className="flex flex-col gap-2">
        {['pending_review', 'published'].includes(status) && (
          <Button type="button" variant="outline" disabled={busy || !storeActive} onClick={() => call('withdraw_product')}>
            Withdraw to edit
          </Button>
        )}
        {['draft', 'rejected', 'published'].includes(status) && (
          <Button
            type="button"
            variant="outline"
            disabled={busy || !storeActive}
            onClick={() => call('set_product_archived', { p_archived: true })}
          >
            Archive
          </Button>
        )}
        {status === 'archived' && (
          <Button
            type="button"
            variant="outline"
            disabled={busy || !storeActive}
            onClick={() => call('set_product_archived', { p_archived: false })}
          >
            Restore as draft
          </Button>
        )}
        {status === 'draft' && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy || !storeActive}
            className="text-danger-foreground hover:bg-destructive/10"
            onClick={deleteDraft}
          >
            Delete draft
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}