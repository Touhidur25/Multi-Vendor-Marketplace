import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'

function Loading() {
  return (
    <div role="status" aria-live="polite" className="grid min-h-[50vh] place-items-center">
      <span className="size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
      <span className="sr-only">Loading</span>
    </div>
  )
}

export function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

export function RequireRole({ role }) {
  const { user, roles, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (!roles.includes(role)) return <Navigate to="/forbidden" replace />
  return <Outlet />
}

// Keeps a role out of a page 
export function BlockRole({ role, to = '/' }) {
  const { roles, loading } = useAuth()

  if (loading) return <Loading />
  if (roles.includes(role)) return <Navigate to={to} replace />
  return <Outlet />
}

// Login, signup and forgot-password are for logged-out visitors only
export function RequireGuest() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Loading />
  if (user) return <Navigate to={location.state?.from?.pathname ?? '/'} replace />
  return <Outlet />
}