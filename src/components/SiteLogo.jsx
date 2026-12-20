import { Link } from 'react-router-dom'
import { Store } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SITE_NAME } from '@/config/site'

export default function SiteLogo({ inverted = false, className }) {
  return (
    <Link to="/" className={cn('inline-flex items-center gap-2 font-semibold', className)}>
      <span
        className={cn(
          'grid size-8 place-items-center rounded-md',
          inverted ? 'bg-white text-primary' : 'bg-primary text-primary-foreground',
        )}
      >
        <Store className="size-5" aria-hidden="true" />
      </span>
      <span className="text-lg tracking-tight">{SITE_NAME}</span>
    </Link>
  )
}