import { describe, it, expect } from 'vitest'
import { PAGE_SIZE, SORTS, cleanSearch } from '@/lib/storefront'
import { childrenOf, descendantIds, pathTo } from '@/features/storefront/categoryTree'

describe('cleanSearch', () => {
  it('removes characters that would break a filter or act as wildcards', () => {
    expect(cleanSearch('  50%_off, (new) "phone"  ')).toBe('50 off new phone')
    expect(cleanSearch("it's *great*")).toBe('it s great')
  })

  it('handles empty input and caps the length', () => {
    expect(cleanSearch(null)).toBe('')
    expect(cleanSearch(undefined)).toBe('')
    expect(cleanSearch('a'.repeat(200))).toHaveLength(80)
  })
})

describe('listing settings', () => {
  it('has the sorts the page offers and a sensible page size', () => {
    expect(Object.keys(SORTS)).toEqual(['newest', 'price_asc', 'price_desc'])
    expect(PAGE_SIZE).toBeGreaterThan(0)
  })
})

describe('category tree', () => {
  const categories = [
    { id: 'a', name: 'Electronics', parent_id: null },
    { id: 'b', name: 'Phones', parent_id: 'a' },
    { id: 'c', name: 'Android', parent_id: 'b' },
    { id: 'd', name: 'Fashion', parent_id: null },
  ]

  it('finds a category and everything below it', () => {
    expect(descendantIds(categories, 'a').sort()).toEqual(['a', 'b', 'c'])
    expect(descendantIds(categories, 'c')).toEqual(['c'])
    expect(descendantIds(categories, 'd')).toEqual(['d'])
  })

  it('builds the path from the top down', () => {
    expect(pathTo(categories, 'c').map((c) => c.name)).toEqual(['Electronics', 'Phones', 'Android'])
    expect(pathTo(categories, 'missing')).toEqual([])
  })

  it('lists direct children and top-level categories', () => {
    expect(childrenOf(categories, 'a').map((c) => c.id)).toEqual(['b'])
    expect(childrenOf(categories, null).map((c) => c.id)).toEqual(['a', 'd'])
  })
})