import { Outlet } from 'react-router-dom'
import { BadgeCheck, ShoppingCart, Store } from 'lucide-react'
import SiteLogo from '@/components/SiteLogo'
import { SITE_NAME } from '@/config/site'

const POINTS = [
  { icon: ShoppingCart, text: 'One cart for items from different sellers' },
  { icon: BadgeCheck, text: 'Every seller is reviewed before they can list' },
  { icon: Store, text: 'Apply to open your own shop when you are ready' },
]

export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <SiteLogo inverted className="text-primary-foreground" />
        <div className="max-w-md">
          <p className="text-3xl font-semibold leading-snug tracking-tight">
            Your cart, orders and shop in one account.
          </p>
          <ul className="mt-8 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-primary-foreground/90">
                <Icon className="size-5 shrink-0 text-marigold" aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-primary-foreground/70">
          © {new Date().getFullYear()} {SITE_NAME}
        </p>
      </aside>

      <main className="flex flex-col">
        <div className="p-4 lg:hidden">
          <SiteLogo />
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-8">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  )
}