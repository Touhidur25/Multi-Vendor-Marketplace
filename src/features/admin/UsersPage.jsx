import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'

const ROLE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'buyer', label: 'Buyers' },
  { value: 'seller', label: 'Sellers' },
  { value: 'admin', label: 'Admins' },
]

const ROLE_STYLES = {
  buyer: 'bg-secondary text-primary',
  seller: 'bg-marigold/20 text-marigold-foreground',
  admin: 'bg-primary text-primary-foreground',
  support: 'bg-muted text-foreground',
  finance: 'bg-muted text-foreground',
}

export default function UsersPage() {
  const [roleFilter, setRoleFilter] = useState('all')
  const [search, setSearch] = useState('')

  const { data: users = [], isLoading, error } = useQuery({
    queryKey: ['admin-users'],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_list_users', { p_limit: 200 })
      if (error) throw error
      return data
    },
  })

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && !u.roles.includes(roleFilter)) return false
      if (!q) return true
      return (u.full_name ?? '').toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    })
  }, [users, roleFilter, search])

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <PageHeader title="Users" description="Every account and the roles it holds." />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-2" role="group" aria-label="Filter by role">
          {ROLE_FILTERS.map((f) => (
            <Button
              key={f.value}
              type="button"
              size="sm"
              variant={roleFilter === f.value ? 'default' : 'outline'}
              aria-pressed={roleFilter === f.value}
              onClick={() => setRoleFilter(f.value)}
            >
              {f.label}
            </Button>
          ))}
        </div>
        <Input
          type="search"
          aria-label="Search by name or email"
          placeholder="Search by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 w-full bg-card sm:ml-auto sm:max-w-xs"
        />
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}

      <div className="overflow-x-auto rounded-lg border bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Name</th>
              <th scope="col" className="px-4 py-3 font-medium">Email</th>
              <th scope="col" className="px-4 py-3 font-medium">Roles</th>
              <th scope="col" className="px-4 py-3 font-medium">Status</th>
              <th scope="col" className="px-4 py-3 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody>
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td colSpan={5} className="px-4 py-3"><Skeleton className="h-5 w-full" /></td>
                </tr>
              ))}

            {!isLoading && visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No accounts match.
                </td>
              </tr>
            )}

            {visible.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="px-4 py-3 font-medium">{u.full_name ?? 'No name'}</td>
                <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                <td className="px-4 py-3">
                  <ul className="flex flex-wrap gap-1.5">
                    {u.roles.map((role) => (
                      <li key={role} className={`rounded px-2 py-0.5 text-xs font-medium ${ROLE_STYLES[role] ?? 'bg-muted'}`}>
                        {role}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      u.status === 'active' ? 'bg-secondary text-primary' : 'bg-destructive/10 text-destructive'
                    }`}
                  >
                    {u.status.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {new Date(u.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!isLoading && (
        <p className="text-sm text-muted-foreground">
          Showing {visible.length} of {users.length} accounts
          {users.length === 200 ? ' (the latest 200)' : ''}.
        </p>
      )}
    </div>
  )
}