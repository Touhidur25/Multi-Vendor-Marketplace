import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import Breadcrumbs from '@/components/Breadcrumbs'
import NotFoundPage from '@/components/NotFoundPage'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import { SITE_NAME } from '@/config/site'
import { useDocumentTitle } from '@/lib/useDocumentTitle'
import { childrenOf, descendantIds, pathTo } from './categoryTree'
import ProductListing from './ProductListing'
import { useCategories } from './useCategories'

export default function CategoryPage() {
  const { slug } = useParams()
  const { categories, isLoading } = useCategories()

  const category = categories.find((c) => c.slug === slug)
  const categoryIds = useMemo(
    () => (category ? descendantIds(categories, category.id) : []),
    [categories, category],
  )

  useDocumentTitle(category ? `${category.name} | ${SITE_NAME}` : null)

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-8">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!category) {
    return <NotFoundPage title="Category not found" text="It may have been removed, or the link is wrong." />
  }

  const trail = pathTo(categories, category.id)
  const subcategories = childrenOf(categories, category.id)

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          ...trail.slice(0, -1).map((c) => ({ label: c.name, to: `/category/${c.slug}` })),
          { label: category.name },
        ]}
      />

      <PageHeader title={category.name} />

      {subcategories.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Sub-categories">
          {subcategories.map((c) => (
            <li key={c.id}>
              <Link
                to={`/category/${c.slug}`}
                className="inline-block rounded-full border bg-card px-4 py-1.5 text-sm hover:bg-secondary"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ProductListing
        key={category.id}
        scope={{ categoryIds }}
        emptyHint="No products in this category yet."
      />
    </div>
  )
}