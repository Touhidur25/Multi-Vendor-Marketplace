import { Link, NavLink, Outlet } from 'react-router-dom'
import SiteLogo from '@/components/SiteLogo'
import { useMyStore } from '@/features/seller/useMyStore'

const navClass = ({ isActive }) =>
  `whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${
    isActive
      ? 'bg-secondary font-medium text-primary'
      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
  }`

export default function SellerLayout() {
  const { data: store } = useMyStore()

  return (
    <div className="min-h-screen">
      <header className="border-b bg-card shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-3">
            <SiteLogo />
            <span className="rounded bg-marigold px-2 py-0.5 text-xs font-medium text-marigold-foreground">
              Seller
            </span>
          </div>
          <nav aria-label="Seller" className="flex gap-1 overflow-x-auto">
            <NavLink to="/seller" end className={navClass}>Overview</NavLink>
            <NavLink to="/seller/products" className={navClass}>Products</NavLink>
            <NavLink to="/seller/store" className={navClass}>Store</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            {store && <span className="hidden text-muted-foreground sm:inline">{store.name}</span>}
            <Link to="/" className="text-muted-foreground hover:text-foreground">
              Back to store
            </Link>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}