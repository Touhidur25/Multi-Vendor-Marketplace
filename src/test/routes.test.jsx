import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, it, expect } from 'vitest'
import { routes } from '@/routes'

describe('routes', () => {
  it.each([
    ['/', 'Buyer home'],
    ['/seller', 'Seller home'],
    ['/admin', 'Admin home'],
  ])('renders %s', (path, text) => {
    const router = createMemoryRouter(routes, { initialEntries: [path] })
    render(<RouterProvider router={router} />)
    expect(screen.getByText(text)).toBeInTheDocument()
  })
})