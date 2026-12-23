import { Link, useNavigate } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import Notice from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import { useMyStore } from '@/features/seller/useMyStore'
import ProductDetailsForm from './ProductDetailsForm'

export default function NewProductPage() {
  const navigate = useNavigate()
  const { data: store, isLoading } = useMyStore()

  let content
  if (isLoading) {
    content = <Skeleton className="h-64 w-full" />
  } else if (!store) {
    content = (
      <div className="space-y-4">
        <Notice tone="info" title="Set up your store first">Products belong to a store.</Notice>
        <Link to="/seller/store" className={buttonVariants()}>Set up your store</Link>
      </div>
    )
  } else if (store.status !== 'active') {
    content = (
      <Notice tone="danger" title="Your store is suspended">
        You can’t add products until it is reactivated.
      </Notice>
    )
  } else {
    content = (
      <ProductDetailsForm
        mode="create"
        store={store}
        editable
        onSaved={(id) => navigate(`/seller/products/${id}`, { replace: true })}
      />
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link to="/seller/products" className="text-sm text-muted-foreground hover:text-foreground">
        ← Products
      </Link>
      <PageHeader
        title="Add a product"
        description="Start with the basics. You’ll add photos and more variants next."
      />
      <div className="rounded-lg border bg-card p-6 shadow-sm">{content}</div>
    </div>
  )
}