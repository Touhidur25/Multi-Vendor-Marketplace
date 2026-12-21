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

async function fetchMfaLevel() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) throw error
  return { currentLevel: data.currentLevel, nextLevel: data.nextLevel }
}

const NO_MFA = { currentLevel: null, nextLevel: null }

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState(null)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setInitializing(false)
    })

    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'SIGNED_OUT') queryClient.clear()
      if (event === 'MFA_CHALLENGE_VERIFIED') queryClient.invalidateQueries({ queryKey: ['mfa'] })
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  const userId = session?.user?.id ?? null

  const account = useQuery({
    queryKey: ['account', userId],
    queryFn: () => fetchAccount(userId),
    enabled: Boolean(userId),
  })

  const mfaQuery = useQuery({
    queryKey: ['mfa', userId],
    queryFn: fetchMfaLevel,
    enabled: Boolean(userId),
  })

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile: account.data?.profile ?? null,
      roles: account.data?.roles ?? [],
      mfa: mfaQuery.data ?? NO_MFA,
      loading:
        initializing || (Boolean(userId) && (account.isLoading || mfaQuery.isLoading)),
      refreshAccount: () => queryClient.invalidateQueries({ queryKey: ['account'] }),

      refreshMfa: () => queryClient.invalidateQueries({ queryKey: ['mfa'] }),
      signOut: () => supabase.auth.signOut(),
    }),
    [
      session,
      account.data,
      account.isLoading,
      mfaQuery.data,
      mfaQuery.isLoading,
      initializing,
      userId,
      queryClient,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}