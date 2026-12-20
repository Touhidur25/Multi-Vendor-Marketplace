import { Link, NavLink, Outlet } from 'react-router-dom'
import SiteLogo from '@/components/SiteLogo'

const navClass = ({ isActive }) =>
  isActive ? 'font-medium text-primary' : 'text-muted-foreground hover:text-foreground'

export default function AdminLayout() {
  return (
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          <SiteLogo />
          <span className="rounded bg-secondary px-2 py-0.5 text-xs font-medium">Admin</span>
          <nav className="flex gap-4 text-sm">
            <NavLink to="/admin" end className={navClass}>Overview</NavLink>
            <NavLink to="/admin/seller-applications" className={navClass}>Seller applications</NavLink>
          </nav>
          <Link to="/" className="ml-auto text-sm hover:underline">Back to store</Link>
        </div>
      </header>
      <main><Outlet /></main>
    </div>
  )
}