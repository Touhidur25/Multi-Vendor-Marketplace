import { describe, it, expect } from 'vitest'
import { formatBdt, minorToInput, parseBdtToMinor, priceIssues } from '@/lib/money'

describe('formatBdt', () => {
  it('shows poisha as taka with two decimals', () => {
    expect(formatBdt(150000)).toBe('৳1,500.00')
    expect(formatBdt(5)).toBe('৳0.05')
    expect(formatBdt(0)).toBe('৳0.00')
    expect(formatBdt(123456789)).toBe('৳1,234,567.89')
  })
})

describe('parseBdtToMinor', () => {
  it('turns typed taka into poisha without floating point', () => {
    expect(parseBdtToMinor('1500')).toBe(150000)
    expect(parseBdtToMinor('1,500.5')).toBe(150050)
    expect(parseBdtToMinor('৳ 20.25')).toBe(2025)
    expect(parseBdtToMinor('0.07')).toBe(7)
  })

  it('rejects anything that is not a plain amount', () => {
    expect(parseBdtToMinor('')).toBeNull()
    expect(parseBdtToMinor('abc')).toBeNull()
    expect(parseBdtToMinor('-5')).toBeNull()
    expect(parseBdtToMinor('12.345')).toBeNull()
  })

  it('round-trips with minorToInput', () => {
    expect(minorToInput(150000)).toBe('1500.00')
    expect(parseBdtToMinor(minorToInput(150005))).toBe(150005)
  })
})

describe('priceIssues', () => {
  it('accepts a price with no sale price, and a lower sale price', () => {
    expect(priceIssues('100', '')).toEqual({})
    expect(priceIssues('100', '80')).toEqual({})
  })

  it('flags bad prices and sale prices that are not lower', () => {
    expect(priceIssues('', '')).toHaveProperty('price')
    expect(priceIssues('0', '')).toHaveProperty('price')
    expect(priceIssues('100', '100')).toHaveProperty('sale_price')
    expect(priceIssues('100', 'x')).toHaveProperty('sale_price')
  })
})