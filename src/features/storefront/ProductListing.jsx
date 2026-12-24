import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import Notice from '@/components/Notice'
import { parseBdtToMinor } from '@/lib/money'
import { PAGE_SIZE, SORTS } from '@/lib/storefront'
import { categoryLabel, descendantIds } from './categoryTree'
import { fetchListing } from './listing'
import Pagination from './Pagination'
import ProductGrid, { ProductGridSkeleton } from './ProductGrid'
import { useCategories } from './useCategories'

const SELECT_CLASS =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

// scope: { categoryIds?, storeId? } fixes where the products come from.
// Everything else (search text, sort, price, page) lives in the URL.
export default function ProductListing({ scope = {}, showCategoryFilter = false, emptyHint }) {
  const [params, setParams] = useSearchParams()
  const { categories } = useCategories()

  const q = params.get('q') ?? ''
  const sort = SORTS[params.get('sort')] ? params.get('sort') : 'newest'
  const minText = params.get('min') ?? ''
  const maxText = params.get('max') ?? ''
  const cat = params.get('cat') ?? ''
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

  const minMinor = minText ? parseBdtToMinor(minText) : null
  const maxMinor = maxText ? parseBdtToMinor(maxText) : null
  const priceInvalid = Boolean((minText && minMinor === null) || (maxText && maxMinor === null))

  const [minInput, setMinInput] = useState(minText)
  const [maxInput, setMaxInput] = useState(maxText)
  useEffect(() => {
    setMinInput(minText)
    setMaxInput(maxText)
  }, [minText, maxText])

  const categoryIds = useMemo(() => {
    if (scope.categoryIds) return scope.categoryIds
    if (showCategoryFilter && cat) return descendantIds(categories, cat)
    return undefined
  }, [scope.categoryIds, showCategoryFilter, cat, categories])

  const categoryOptions = useMemo(
    () =>
      categories
        .map((c) => ({ value: c.id, label: categoryLabel(categories, c) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [categories],
  )

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['storefront-listing', q, sort, minMinor, maxMinor, page, categoryIds, scope.storeId],
    placeholderData: keepPreviousData,
    queryFn: () =>
      fetchListing({
        q,
        categoryIds,
        storeId: scope.storeId,
        sort,
        minMinor: priceInvalid ? null : minMinor,
        maxMinor: priceInvalid ? null : maxMinor,
        page,
      }),
  })

  function update(changes, { resetPage = true } = {}) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    if (resetPage) next.delete('page')
    setParams(next)
  }

  function applyPrice(e) {
    e.preventDefault()
    update({ min: minInput.trim(), max: maxInput.trim() })
  }

  const hasFilters = Boolean(minText || maxText || (showCategoryFilter && cat))
  const total = data?.total ?? 0
  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="space-y-6" aria-label="Filters">
        {showCategoryFilter && (
          <div className="space-y-1.5">
            <Label htmlFor="filter-category">Category</Label>
            <select
              id="filter-category"
              value={cat}
              onChange={(e) => update({ cat: e.target.value })}
              className={SELECT_CLASS}
            >
              <option value="">All categories</option>
              {categoryOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <form onSubmit={applyPrice} className="space-y-3">
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Price (৳)</legend>
            <div className="flex items-center gap-2">
              <Input
                aria-label="Minimum price"
                inputMode="decimal"
                placeholder="Min"
                value={minInput}
                onChange={(e) => setMinInput(e.target.value)}
                className="h-9"
              />
              <span aria-hidden="true">–</span>
              <Input
                aria-label="Maximum price"
                inputMode="decimal"
                placeholder="Max"
                value={maxInput}
                onChange={(e) => setMaxInput(e.target.value)}
                className="h-9"
              />
            </div>
          </fieldset>
          {priceInvalid && (
            <p role="alert" className="text-sm text-destructive">
              Enter prices like 500 or 1500.50.
            </p>
          )}
          <Button type="submit" variant="outline" size="sm">
            Apply
          </Button>
        </form>

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => update({ min: '', max: '', cat: '' })}
          >
            Clear filters
          </Button>
        )}
      </aside>

      <section aria-label="Products">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {data && !data.outOfRange ? `${total} product${total === 1 ? '' : 's'}` : ''}
          </p>
          <div className="flex items-center gap-2">
            <Label htmlFor="sort" className="text-sm text-muted-foreground">
              Sort by
            </Label>
            <select
              id="sort"
              value={sort}
              onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })}
              className={`${SELECT_CLASS} w-auto`}
            >
              {Object.entries(SORTS).map(([key, s]) => (
                <option key={key} value={key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error ? (
          <Notice tone="danger" title="Couldn’t load products">
            {error.message}
          </Notice>
        ) : isLoading ? (
          <ProductGridSkeleton />
        ) : data.outOfRange ? (
          <div className="rounded-lg border bg-card p-8 text-center">
            <p className="text-muted-foreground">That page doesn’t exist.</p>
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() => update({ page: '' }, { resetPage: false })}
            >
              Go to the first page
            </Button>
          </div>
        ) : data.rows.length === 0 ? (
          <p className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
            {hasFilters || q ? 'No products match. Try changing your filters.' : emptyHint ?? 'No products yet.'}
          </p>
        ) : (
          <div className={isFetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            <ProductGrid products={data.rows} />
            <Pagination
              page={page}
              totalPages={totalPages}
              onChange={(p) => {
                update({ page: p > 1 ? String(p) : '' }, { resetPage: false })
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          </div>
        )}
      </section>
    </div>
  )
}