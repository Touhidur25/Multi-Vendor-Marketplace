import { render, screen, cleanup } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, it, expect, afterEach } from 'vitest'
import { routes } from '@/routes'
import { AuthProvider } from '@/features/auth/AuthProvider'

afterEach(() => {
  cleanup()
})

function renderAt(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })

  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
}

describe('routes', () => {
  it('shows the home page to logged-out visitors', async () => {
    renderAt('/')

    expect(
      await screen.findByRole('heading', { name: /check out once/i }),
    ).toBeInTheDocument()
  })

  it.each(['/seller', '/admin', '/account', '/become-a-seller'])(
    'redirects %s to login when logged out',
    async (path) => {
      renderAt(path)

      expect(
        await screen.findAllByRole('heading', { name: 'Welcome back' }),
      ).not.toHaveLength(0)
    },
  )
})
