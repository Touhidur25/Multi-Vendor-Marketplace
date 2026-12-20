import { Link } from 'react-router-dom'

export default function ForbiddenPage() {
  return (
    <div className="mx-auto mt-16 max-w-md text-center">
      <h1 className="text-2xl font-semibold">403</h1>
      <p className="mt-2">You don’t have access to this page.</p>
      <Link to="/" className="mt-4 inline-block underline">Go home</Link>
    </div>
  )
}