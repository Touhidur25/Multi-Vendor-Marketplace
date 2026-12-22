import Notice from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'
import CreateStoreForm from './CreateStoreForm'
import EditStoreForm from './EditStoreForm'
import { useMyStore } from './useMyStore'

export default function StorePage() {
  const { data: store, isLoading, error, refresh } = useMyStore()

  let content
  if (isLoading) {
    content = (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  } else if (error) {
    content = <Notice tone="danger" title="Couldn’t load your store">{error.message}</Notice>
  } else if (!store) {
    content = (
      <>
        <p className="mb-6 text-muted-foreground">
          Start with a name and an address. You can add your logo, banner and policies right after.
        </p>
        <CreateStoreForm onCreated={refresh} />
      </>
    )
  } else {
    content = (
      <div className="space-y-6">
        {store.status === 'suspended' && (
          <Notice tone="danger" title="Your store is suspended">
            Buyers can’t see it right now. You can still edit your details. Contact support to
            have it reviewed.
          </Notice>
        )}
        <EditStoreForm store={store} onSaved={refresh} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <PageHeader
        title={store ? 'Your store' : 'Set up your store'}
        description="This is what buyers see when they visit your shop."
        actions={
          store ? (
            <StatusBadge tone={STATUS_TONE[store.status]}>{STATUS_LABEL[store.status]}</StatusBadge>
          ) : null
        }
      />
      <div className="rounded-lg border bg-card p-6 shadow-sm">{content}</div>
    </div>
  )
}