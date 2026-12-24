import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import Breadcrumbs from '@/components/Breadcrumbs'
import NotFoundPage from '@/components/NotFoundPage'
import Notice from '@/components/Notice'
import Skeleton from '@/components/Skeleton'
import { SITE_NAME } from '@/config/site'
import { formatBdt } from '@/lib/money'
import { PRODUCT_BUCKET, STORE_BUCKET, publicImageUrl } from '@/lib/storage'
import { useDocumentTitle } from '@/lib/useDocumentTitle'
import { cn } from '@/lib/utils'
import { pathTo } from './categoryTree'
import { CARD_COLUMNS } from './listing'
import ProductGallery from './ProductGallery'
import ProductGrid from './ProductGrid'
import { useCategories } from './useCategories'

const PRODUCT_SELECT = `
  id, title, slug, description, seo_title, seo_description, category_id,
  stores!inner(id, name, slug, logo_path, return_policy, shipping_policy),
  categories(id, name, slug),
  brands(name),
  product_variants(id, title, attributes, price_minor, sale_price_minor, is_active, sort_order),
  product_images(id, path, alt_text, sort_order)
`

export default function ProductPage() {
  const { storeSlug, productSlug } = useParams()
  const { categories } = useCategories()
  const [variantId, setVariantId] = useState(null)

  const { data: product, isLoading, error } = useQuery({
    queryKey: ['product-page', storeSlug, productSlug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('slug', productSlug)
        .eq('status', 'published')
        .eq('stores.slug', storeSlug)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  const { data: related = [] } = useQuery({
    queryKey: ['related-products', product?.category_id, product?.id],
    enabled: Boolean(product?.category_id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('storefront_products')
        .select(CARD_COLUMNS)
        .eq('category_id', product.category_id)
        .neq('id', product.id)
        .order('published_at', { ascending: false })
        .limit(4)
      if (error) throw error
      return data
    },
  })

  const variants = useMemo(
    () =>
      (product?.product_variants ?? [])
        .filter((v) => v.is_active)
        .sort((a, b) => a.sort_order - b.sort_order),
    [product],
  )
  const images = useMemo(
    () =>
      [...(product?.product_images ?? [])]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((img) => ({ ...img, url: publicImageUrl(PRODUCT_BUCKET, img.path) })),
    [product],
  )

  useDocumentTitle(
    product ? product.seo_title || `${product.title} | ${SITE_NAME}` : null,
    product?.seo_description || product?.description?.slice(0, 160),
  )

  if (isLoading) {
    return (
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-2">
        <Skeleton className="aspect-square w-full" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Notice tone="danger" title="Couldn’t load this product">{error.message}</Notice>
      </div>
    )
  }

  if (!product || variants.length === 0) {
    return <NotFoundPage title="Product not found" text="It may have been removed, or the link is wrong." />
  }

  const store = product.stores
  const selected = variants.find((v) => v.id === variantId) ?? variants[0]
  const onSale = selected.sale_price_minor != null
  const percentOff = onSale
    ? Math.round(((selected.price_minor - selected.sale_price_minor) / selected.price_minor) * 100)
    : 0
  const attributes = Object.entries(selected.attributes ?? {})
  const trail = product.category_id ? pathTo(categories, product.category_id) : []
  const hasPolicies = store.shipping_policy || store.return_policy

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          ...trail.map((c) => ({ label: c.name, to: `/category/${c.slug}` })),
          { label: product.title },
        ]}
      />

      <div className="grid gap-8 md:grid-cols-2">
        <ProductGallery images={images} title={product.title} />

        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">{product.title}</h1>
            <p className="text-sm text-muted-foreground">
              Sold by{' '}
              <Link to={`/store/${store.slug}`} className="font-medium text-primary hover:underline">
                {store.name}
              </Link>
              {product.brands?.name && <> · Brand: {product.brands.name}</>}
            </p>
          </div>

          <div className="flex flex-wrap items-baseline gap-3">
            <p className="text-3xl font-bold">
              {formatBdt(onSale ? selected.sale_price_minor : selected.price_minor)}
            </p>
            {onSale && (
              <>
                <p className="text-lg text-muted-foreground line-through">{formatBdt(selected.price_minor)}</p>
                <span className="rounded bg-marigold px-2 py-0.5 text-sm font-semibold text-marigold-foreground">
                  {percentOff}% off
                </span>
              </>
            )}
          </div>

          {variants.length > 1 && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Choose an option</legend>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => (
                  <label
                    key={v.id}
                    className={cn(
                      'cursor-pointer rounded-md border px-3 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                      selected.id === v.id
                        ? 'border-primary bg-secondary font-medium text-primary'
                        : 'hover:bg-muted',
                    )}
                  >
                    <input
                      type="radio"
                      name="variant"
                      className="sr-only"
                      checked={selected.id === v.id}
                      onChange={() => setVariantId(v.id)}
                    />
                    {v.title}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {attributes.length > 0 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {attributes.map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-muted-foreground">{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="space-y-2">
            {/* Cart and checkout arrive in a later phase, so this stays disabled for now */}
            <Button type="button" size="lg" className="w-full sm:w-auto" disabled>
              Add to cart
            </Button>
            <p className="text-sm text-muted-foreground">Cart and checkout are coming soon.</p>
          </div>

          {product.description && (
            <section aria-label="Description" className="space-y-2">
              <h2 className="text-lg font-semibold">About this product</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed">{product.description}</p>
            </section>
          )}

          <section aria-label="Seller" className="flex items-center gap-3 rounded-lg border bg-card p-4">
            <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted text-sm font-semibold">
              {store.logo_path ? (
                <img src={publicImageUrl(STORE_BUCKET, store.logo_path)} alt="" className="size-full object-cover" />
              ) : (
                store.name.slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{store.name}</p>
              <Link to={`/store/${store.slug}`} className="text-sm text-primary hover:underline">
                Visit store
              </Link>
            </div>
          </section>

          {hasPolicies && (
            <div className="divide-y rounded-lg border bg-card">
              {store.shipping_policy && (
                <details className="p-4">
                  <summary className="cursor-pointer font-medium">Shipping</summary>
                  <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{store.shipping_policy}</p>
                </details>
              )}
              {store.return_policy && (
                <details className="p-4">
                  <summary className="cursor-pointer font-medium">Returns</summary>
                  <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{store.return_policy}</p>
                </details>
              )}
            </div>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section aria-label="Related products" className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">You might also like</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  )
}