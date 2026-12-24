export const PAGE_SIZE = 12

export const SORTS = {
  newest: { label: 'Newest', column: 'published_at', ascending: false },
  price_asc: { label: 'Price: low to high', column: 'min_price_minor', ascending: true },
  price_desc: { label: 'Price: high to low', column: 'min_price_minor', ascending: false },
}


export function cleanSearch(text) {
  return (text ?? '')
    .replace(/[%_*,()\\"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}