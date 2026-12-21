import { Link, useNavigate } from 'react-router-dom'
import { LayoutDashboard, LogOut, Search, ShieldCheck, Store, User } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import SiteLogo from '@/components/SiteLogo'
import { useAuth } from '@/features/auth/useAuth'

export default function SiteHeader() {
  const navigate = useNavigate()
  const { user, profile, roles, signOut } = useAuth()

  const displayName = profile?.full_name || user?.email || ''
  const initials =
    displayName.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?'
  const isSeller = roles.includes('seller')
  const isAdmin = roles.includes('admin')

  return (
    <header className="sticky top-0 z-40 border-b bg-card shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <SiteLogo />


        <form
          role="search"
          onSubmit={(e) => e.preventDefault()}
          className="relative order-last w-full md:order-none md:max-w-xl md:flex-1"
        >
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search products and shops"
            placeholder="Search products and shops"
            className="h-10 bg-background pl-9"
          />
        </form>

        <nav className="ml-auto flex items-center gap-2">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Account menu"
                className={cn(buttonVariants({ variant: 'ghost' }), 'h-auto gap-2 px-2 py-1.5')}
              >
                <span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {initials}
                </span>
                <span className="hidden max-w-32 truncate text-sm sm:inline">{displayName}</span>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal">
                    <span className="block truncate text-sm font-medium text-foreground">{displayName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />

                <DropdownMenuItem onClick={() => navigate('/account')}>
                  <User className="size-4" aria-hidden="true" />
                  My account
                </DropdownMenuItem>

                {isAdmin ? (
                  <DropdownMenuItem onClick={() => navigate('/admin')}>
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    Admin dashboard
                  </DropdownMenuItem>
                ) : isSeller ? (
                  <DropdownMenuItem onClick={() => navigate('/seller')}>
                    <LayoutDashboard className="size-4" aria-hidden="true" />
                    Seller dashboard
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => navigate('/become-a-seller')}>
                    <Store className="size-4" aria-hidden="true" />
                    Become a seller
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()}>
                  <LogOut className="size-4" aria-hidden="true" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link to="/login" className={buttonVariants({ variant: 'ghost' })}>Log in</Link>
              <Link to="/signup" className={buttonVariants()}>Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}