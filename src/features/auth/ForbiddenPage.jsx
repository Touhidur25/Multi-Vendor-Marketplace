import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'

export default function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-destructive/10 text-destructive">
        <ShieldAlert className="size-7" aria-hidden="true" />
      </span>
      <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-danger-foreground">
        Error 403
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight">Access denied</h1>
      <p className="mt-2 text-muted-foreground">
        Your account doesn’t have permission to open this page.
      </p>
      <Link to="/" className={`${buttonVariants()} mt-6`}>
        Go to home
      </Link>
    </div>
  )
}