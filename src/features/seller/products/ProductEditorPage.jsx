import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import Notice from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'
import { useMyStore } from '@/features/seller/useMyStore'
import ProductDetailsForm from './ProductDetailsForm'
import VariantsSection from './VariantsSection'
import ImagesSection from './ImagesSection'
import ProductStatusPanel from './ProductStatusPanel'

function Section({ title, children }) {
  return (
    <section className="rounded-lg border bg-card p-6 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

export default function ProductEditorPage() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: store } = useMyStore()

  const { data: product, isLoading, error } = useQuery({
    queryKey: ['product', productId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select('*, product_variants(*), product_images(*)')
        .eq('id', productId)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['product', productId] })
    queryClient.invalidateQueries({ queryKey: ['seller-products'] })
    queryClient.invalidateQueries({ queryKey: ['seller-product-counts'] })
  }

  const back = (
    <Link to="/seller/products" className="text-sm text-muted-foreground hover:text-foreground">
      ← Products
    </Link>
  )

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8">
        {back}
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        {back}
        <Notice tone="danger" title="Product not found">
          {error?.message ?? 'It may have been deleted, or it is not in your store.'}
        </Notice>
      </div>
    )
  }

  const storeActive = store?.status === 'active'
  const canEditDetails = storeActive && ['draft', 'rejected'].includes(product.status)
  const canEditVariants = storeActive && ['draft', 'rejected', 'published'].includes(product.status)
  const variants = product.product_variants
  const images = product.product_images

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      {back}
      <PageHeader
        title={product.title}
        description={`/${product.slug}`}
        actions={<StatusBadge tone={STATUS_TONE[product.status]}>{STATUS_LABEL[product.status]}</StatusBadge>}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Section title="Details">
            {!canEditDetails && storeActive && (
              <p className="mb-4 text-sm text-muted-foreground">
                Details can be edited while the product is a draft or rejected.
              </p>
            )}
            <ProductDetailsForm
              mode="edit"
              store={store}
              product={product}
              editable={canEditDetails}
              onSaved={refresh}
            />
          </Section>

          <Section title="Variants and prices">
            <VariantsSection
              product={product}
              variants={variants}
              canEdit={canEditVariants}
              canDelete={canEditDetails}
              onChanged={refresh}
            />
          </Section>

          <Section title="Images">
            <ImagesSection
              product={product}
              images={images}
              storeId={product.store_id}
              canEdit={canEditDetails}
              onChanged={refresh}
            />
          </Section>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <ProductStatusPanel
            product={product}
            variants={variants}
            images={images}
            storeActive={storeActive}
            onChanged={refresh}
            onDeleted={() => {
              refresh()
              navigate('/seller/products', { replace: true })
            }}
          />
        </aside>
      </div>
    </div>
  )
}