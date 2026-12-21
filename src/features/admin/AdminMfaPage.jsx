import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import AuthCard from '@/features/auth/AuthCard'
import { useAuth } from '@/features/auth/useAuth'

const schema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})

export default function AdminMfaPage() {
  const navigate = useNavigate()
  const { mfa, refreshMfa, signOut } = useAuth()

  const [status, setStatus] = useState('loading') 
  const [verifiedFactorId, setVerifiedFactorId] = useState(null)
  const [enrollment, setEnrollment] = useState(null) // { id, qr, secret }
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })

  useEffect(() => {
    let cancelled = false
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        setServerError(error.message)
        setStatus('setup')
        return
      }
      const verified = data.totp.find((f) => f.status === 'verified')
      if (verified) {
        setVerifiedFactorId(verified.id)
        setStatus('verify')
      } else {
        setStatus('setup')
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function startEnrollment() {
    setBusy(true)
    setServerError('')

    const { data: factors } = await supabase.auth.mfa.listFactors()
    for (const f of factors?.all ?? []) {
      if (f.factor_type === 'totp' && f.status === 'unverified') {
        await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Authenticator ${Date.now()}`,
    })
    setBusy(false)
    if (error) return setServerError(error.message)

    setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }

  async function onSubmit({ code }) {
    setServerError('')
    const factorId = enrollment?.id ?? verifiedFactorId
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    if (error) {
      reset()
      return setServerError(error.message)
    }
    await refreshMfa()
    navigate('/admin', { replace: true })
  }

  if (mfa.currentLevel === 'aal2') return <Navigate to="/admin" replace />

  const logout = (
    <Button type="button" variant="link" className="h-auto p-0" onClick={() => signOut()}>
      Log out
    </Button>
  )

  const codeForm = (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <TextField
        id="code"
        label="6-digit code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        registration={register('code')}
        error={errors.code}
      />
      {serverError && <p role="alert" className="text-sm text-destructive">{serverError}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Checking…' : 'Verify'}
      </Button>
    </form>
  )

  if (status === 'loading') {
    return (
      <AuthCard title="Admin security">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </AuthCard>
    )
  }

  if (status === 'verify') {
    return (
      <AuthCard
        title="Enter your code"
        subtitle="Open your authenticator app and enter the 6-digit code for this account."
        footer={logout}
      >
        {codeForm}
      </AuthCard>
    )
  }

  if (!enrollment) {
    return (
      <AuthCard
        title="Protect your admin account"
        subtitle="Admin accounts need a second step. You’ll use an authenticator app on your phone."
        footer={logout}
      >
        {serverError && <p role="alert" className="mb-4 text-sm text-destructive">{serverError}</p>}
        <Button type="button" size="lg" className="w-full" disabled={busy} onClick={startEnrollment}>
          {busy ? 'Starting…' : 'Set up authenticator app'}
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Scan the QR code"
      subtitle="Open your authenticator app, add an account, and scan this code."
      footer={logout}
    >
      <img
        src={enrollment.qr}
        alt="QR code for your authenticator app"
        className="mx-auto size-44 rounded-md border bg-white p-2"
      />

      <div className="mt-4 rounded-md border bg-background p-3 text-sm">
        <p className="font-medium">Can’t scan? Enter this key instead</p>
        <code className="mt-1 block break-all text-xs">{enrollment.secret}</code>
        <p className="mt-2 text-muted-foreground">
          Save this key somewhere safe, like a password manager. You need it to set up a new phone.
        </p>
      </div>

      <p className="mb-3 mt-6 text-sm text-muted-foreground">
        Then enter the 6-digit code your app shows to finish.
      </p>
      {codeForm}
    </AuthCard>
  )
}