import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { AuthContext } from './AuthContext'

async function fetchAccount(userId) {
  const [profileRes, rolesRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase.from('user_roles').select('role').eq('user_id', userId),
  ])
  if (profileRes.error) throw profileRes.error
  if (rolesRes.error) throw rolesRes.error
  return { profile: profileRes.data, roles: rolesRes.data.map((r) => r.role) }
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState(null)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setInitializing(false)
    })

    // Keep this callback synchronous: never await Supabase calls inside it.
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'SIGNED_OUT') queryClient.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  const userId = session?.user?.id ?? null

  const account = useQuery({
    queryKey: ['account', userId],
    queryFn: () => fetchAccount(userId),
    enabled: Boolean(userId),
  })

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile: account.data?.profile ?? null,
      roles: account.data?.roles ?? [],
      loading: initializing || (Boolean(userId) && account.isLoading),
      refreshAccount: () => queryClient.invalidateQueries({ queryKey: ['account'] }),
      signOut: () => supabase.auth.signOut(),
    }),
    [session, account.data, account.isLoading, initializing, userId, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}