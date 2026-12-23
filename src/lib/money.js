export function formatBdt(minor) {
  if (minor === null || minor === undefined) return ''
  const whole = Math.trunc(minor / 100)
  const fraction = String(minor % 100).padStart(2, '0')
  return `৳${whole.toLocaleString('en-US')}.${fraction}`
}

export function parseBdtToMinor(input) {
  const cleaned = String(input ?? '').replace(/[৳,\s]/g, '')
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(cleaned)
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}


export function minorToInput(minor) {
  if (minor === null || minor === undefined) return ''
  return `${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, '0')}`
}


export function priceIssues(priceText, salePriceText) {
  const issues = {}
  const price = parseBdtToMinor(priceText)

  if (price === null || price <= 0) {
    issues.price = 'Enter a price like 1500 or 1500.50'
    return issues
  }
  if (salePriceText) {
    const sale = parseBdtToMinor(salePriceText)
    if (sale === null) issues.sale_price = 'Enter a valid sale price'
    else if (sale >= price) issues.sale_price = 'Sale price must be lower than the price'
  }
  return issues
}