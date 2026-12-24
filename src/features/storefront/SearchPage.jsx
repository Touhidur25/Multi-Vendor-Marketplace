import { useSearchParams } from 'react-router-dom'
import PageHeader from '@/components/PageHeader'
import { SITE_NAME } from '@/config/site'
import { cleanSearch } from '@/lib/storefront'
import { useDocumentTitle } from '@/lib/useDocumentTitle'
import ProductListing from './ProductListing'

export default function SearchPage() {
  const [params] = useSearchParams()
  const q = cleanSearch(params.get('q'))

  useDocumentTitle(q ? `Search: ${q} | ${SITE_NAME}` : `All products | ${SITE_NAME}`)

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <PageHeader
        title={q ? `Results for “${q}”` : 'All products'}
        description={q ? undefined : 'Browse everything on the marketplace.'}
      />
      <ProductListing showCategoryFilter emptyHint="No products yet." />
    </div>
  )
}