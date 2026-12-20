import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import AuthCard from './AuthCard'

const schema = z.object({ email: z.string().trim().email('Enter a valid email') })

export default function ForgotPasswordPage() {
  const [serverError, setServerError] = useState('')
  const [sent, setSent] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })

  async function onSubmit({ email }) {
    setServerError('')
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error?.status === 429) {
      return setServerError('Too many requests. Please try again later.')
    }
    // Same message whether or not the account exists (no account enumeration)
    setSent(true)
  }

  if (sent) {
    return (
      <AuthCard title="Check your email">
        <p className="text-sm">If an account exists for that email, a reset link is on its way.</p>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Reset your password">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField id="email" label="Email" type="email" autoComplete="email"
          registration={register('email')} error={errors.email} />
        {serverError && <p className="text-sm text-destructive">{serverError}</p>}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="mt-4 text-sm">
        <Link to="/login" className="underline">Back to log in</Link>
      </p>
    </AuthCard>
  )
}