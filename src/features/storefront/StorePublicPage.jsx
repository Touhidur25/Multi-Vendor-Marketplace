import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Mail, Phone } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import NotFoundPage from '@/components/NotFoundPage'
import Notice from '@/components/Notice'
import Skeleton from '@/components/Skeleton'
import { SITE_NAME } from '@/config/site'
import { STORE_BUCKET, publicImageUrl } from '@/lib/storage'
import { useDocumentTitle } from '@/lib/useDocumentTitle'
import ProductListing from './ProductListing'

export default function StorePublicPage() {
  const { slug } = useParams()

  const { data: store, isLoading, error } = useQuery({
    queryKey: ['public-store', slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('slug', slug)
        .eq('status', 'active')
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  useDocumentTitle(store ? `${store.name} | ${SITE_NAME}` : null, store?.description?.slice(0, 160))

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-8">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-8 w-1/3" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Notice tone="danger" title="Couldn’t load this store">{error.message}</Notice>
      </div>
    )
  }

  if (!store) {
    return <NotFoundPage title="Store not found" text="It may be closed, or the link is wrong." />
  }

  const banner = publicImageUrl(STORE_BUCKET, store.banner_path)
  const logo = publicImageUrl(STORE_BUCKET, store.logo_path)

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8">
      <header className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <div className="h-32 bg-secondary sm:h-48">
          {banner && <img src={banner} alt="" className="size-full object-cover" />}
        </div>

        <div className="flex flex-wrap items-start gap-4 p-5">
          <div className="-mt-12 grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border-4 border-card bg-muted text-2xl font-bold sm:size-24">
            {logo ? (
              <img src={logo} alt="" className="size-full object-cover" />
            ) : (
              store.name.slice(0, 1).toUpperCase()
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <h1 className="text-2xl font-bold tracking-tight">{store.name}</h1>
            {store.description && (
              <p className="max-w-2xl whitespace-pre-line text-sm text-muted-foreground">{store.description}</p>
            )}
            {(store.contact_email || store.contact_phone) && (
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {store.contact_email && (
                  <li className="flex items-center gap-1.5">
                    <Mail className="size-4 text-muted-foreground" aria-hidden="true" />
                    <a href={`mailto:${store.contact_email}`} className="text-primary hover:underline">
                      {store.contact_email}
                    </a>
                  </li>
                )}
                {store.contact_phone && (
                  <li className="flex items-center gap-1.5">
                    <Phone className="size-4 text-muted-foreground" aria-hidden="true" />
                    {store.contact_phone}
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>

        {(store.shipping_policy || store.return_policy) && (
          <div className="grid divide-y border-t sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            {store.shipping_policy && (
              <details className="p-4">
                <summary className="cursor-pointer font-medium">Shipping policy</summary>
                <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{store.shipping_policy}</p>
              </details>
            )}
            {store.return_policy && (
              <details className="p-4">
                <summary className="cursor-pointer font-medium">Return policy</summary>
                <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{store.return_policy}</p>
              </details>
            )}
          </div>
        )}
      </header>

      <section aria-label={`Products from ${store.name}`} className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Products</h2>
        <ProductListing key={store.id} scope={{ storeId: store.id }} emptyHint="This store has no products yet." />
      </section>
    </div>
  )
}