import { Link } from 'react-router-dom'
import SiteLogo from '@/components/SiteLogo'
import { SITE_NAME } from '@/config/site'
import { useAuth } from '@/features/auth/useAuth'

export default function SiteFooter() {
  const { user } = useAuth()

  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:flex-row sm:justify-between">
        <div className="max-w-xs space-y-2">
          <SiteLogo />
          <p className="text-sm text-muted-foreground">Independent sellers, one checkout.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="space-y-2 text-sm">
            <li><Link to="/" className="hover:underline">Home</Link></li>
            {!user && (
              <>
                <li><Link to="/login" className="hover:underline">Log in</Link></li>
                <li><Link to="/signup" className="hover:underline">Create account</Link></li>
              </>
            )}
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-4 text-sm text-muted-foreground">
          © {new Date().getFullYear()} {SITE_NAME}
        </p>
      </div>
    </footer>
  )
}