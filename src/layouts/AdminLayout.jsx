import { Link, NavLink, Outlet } from 'react-router-dom'
import SiteLogo from '@/components/SiteLogo'

const navClass = ({ isActive }) =>
  `whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${
    isActive
      ? 'bg-secondary font-medium text-primary'
      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
  }`

export default function AdminLayout() {
  return (
    <div className="min-h-screen">
      <header className="border-b bg-card shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-3">
            <SiteLogo />
            <span className="rounded bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
              Admin
            </span>
          </div>
          <nav aria-label="Admin" className="flex gap-1 overflow-x-auto">
            <NavLink to="/admin" end className={navClass}>Overview</NavLink>
            <NavLink to="/admin/users" className={navClass}>Users</NavLink>
            <NavLink to="/admin/seller-applications" className={navClass}>Seller applications</NavLink>
            <NavLink to="/admin/stores" className={navClass}>Stores</NavLink>
            <NavLink to="/admin/products" className={navClass}>Products</NavLink>
            <NavLink to="/admin/categories" className={navClass}>Categories</NavLink>
            <NavLink to="/admin/brands" className={navClass}>Brands</NavLink>
          </nav>
          <Link to="/" className="ml-auto text-sm text-muted-foreground hover:text-foreground">
            Back to store
          </Link>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}