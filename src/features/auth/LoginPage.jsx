import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import AuthCard from './AuthCard'
import GoogleButton from './GoogleButton'
import OrDivider from './OrDivider'
import { useAuth } from './useAuth'

const schema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
})

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading } = useAuth()
  const redirectTo = location.state?.from?.pathname ?? '/'

  const [serverError, setServerError] = useState('')
  const [needsVerification, setNeedsVerification] = useState(false)
  const [resendMessage, setResendMessage] = useState('')

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })

  async function onSubmit({ email, password }) {
    setServerError('')
    setNeedsVerification(false)
    setResendMessage('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) {
        return setNeedsVerification(true)
      }
      return setServerError(error.message)
    }
    navigate(redirectTo, { replace: true })
  }

  async function resend() {
    setResendMessage('')
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: getValues('email').trim(),
      options: { emailRedirectTo: `${window.location.origin}/login` },
    })
    if (error) {
      setResendMessage(
        error.status === 429 ? 'Too many emails sent. Try again later.' : error.message,
      )
    } else {
      setResendMessage('Verification email sent. Check your inbox.')
    }
  }

  // Already logged in (for example, right after clicking the verification link)
  if (!loading && user) return <Navigate to={redirectTo} replace />

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to continue shopping."
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <GoogleButton />
      <OrDivider />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField id="email" label="Email" type="email" autoComplete="email"
          registration={register('email')} error={errors.email} />

        <div className="space-y-1">
          <TextField id="password" label="Password" type="password" autoComplete="current-password"
            registration={register('password')} error={errors.password} />
          <div className="text-right">
            <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>

        {serverError && (
          <p role="alert" className="text-sm text-destructive">
            {serverError}
          </p>
        )}

        {needsVerification && (
          <div role="alert" className="rounded-md border border-warning/50 bg-warning/15 p-3 text-sm">
            <p className="font-medium">Verify your email to log in</p>
            <p className="mt-1 text-muted-foreground">
              We sent a link when you signed up. Click it, then log in.
            </p>
            <Button type="button" variant="link" className="h-auto p-0" onClick={resend}>
              Resend verification email
            </Button>
            {resendMessage && <p className="mt-1">{resendMessage}</p>}
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthCard>
  )
}