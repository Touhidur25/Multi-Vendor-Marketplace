import { Link, isRouteErrorResponse, useRouteError } from 'react-router-dom'

export default function RouteError() {
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  if (!notFound) console.error(error)

  return (
    <div className="mx-auto mt-24 max-w-md px-4 text-center">
      <h1 className="text-2xl font-semibold">
        {notFound ? 'Page not found' : 'Something went wrong'}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {notFound ? 'The page you’re looking for doesn’t exist.' : 'Try again, or go back to the home page.'}
      </p>
      <Link to="/" className="mt-6 inline-block font-medium text-primary hover:underline">
        Go to home
      </Link>
    </div>
  )
}