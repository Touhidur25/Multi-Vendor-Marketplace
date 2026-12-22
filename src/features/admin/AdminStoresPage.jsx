import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Store } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { STORE_BUCKET, publicImageUrl } from '@/lib/storage'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'

export default function AdminStoresPage() {
  const queryClient = useQueryClient()
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const { data: stores = [], isLoading, error } = useQuery({
    queryKey: ['admin-stores'],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stores')
        .select('*, profiles!owner_id(full_name)')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })

  async function setStatus(store, status) {
    if (status === 'suspended' && !window.confirm(`Suspend "${store.name}"? Buyers won’t be able to see it.`)) {
      return
    }
    setActionError('')
    setBusyId(store.id)
    const { error } = await supabase.rpc('admin_set_store_status', {
      p_store_id: store.id,
      p_status: status,
    })
    setBusyId(null)
    if (error) return setActionError(error.message)
    queryClient.invalidateQueries({ queryKey: ['admin-stores'] })
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader title="Stores" description="Every seller store. Suspended stores are hidden from buyers." />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-danger-foreground">
          {actionError}
        </p>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : stores.length === 0 ? (
        <p className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
          No stores yet. They appear here once approved sellers open one.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card shadow-sm">
          {stores.map((s) => {
            const logo = publicImageUrl(STORE_BUCKET, s.logo_path)
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted">
                  {logo ? (
                    <img src={logo} alt="" className="size-full object-cover" />
                  ) : (
                    <Store className="size-5 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{s.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    /store/{s.slug} · {s.profiles?.full_name ?? 'Unnamed owner'}
                  </p>
                </div>

                <StatusBadge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</StatusBadge>

                {s.status === 'active' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === s.id}
                    className="border-destructive/40 text-danger-foreground hover:bg-destructive/10"
                    onClick={() => setStatus(s, 'suspended')}
                  >
                    Suspend
                  </Button>
                )}
                {s.status === 'suspended' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === s.id}
                    className="border-success/50 text-success-foreground hover:bg-success/10"
                    onClick={() => setStatus(s, 'active')}
                  >
                    Reactivate
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}