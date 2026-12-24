import { Link } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'

export default function NotFoundPage({
  title = 'Page not found',
  text = 'The page you’re looking for doesn’t exist.',
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Error 404</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted-foreground">{text}</p>
      <Link to="/" className={`${buttonVariants()} mt-6`}>
        Go to home
      </Link>
    </div>
  )
}