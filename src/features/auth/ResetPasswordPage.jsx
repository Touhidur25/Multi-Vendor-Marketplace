import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import AuthCard from './AuthCard'
import { useAuth } from './useAuth'

const schema = z
  .object({
    password: z.string().min(8, 'At least 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: 'Passwords do not match',
    path: ['confirm'],
  })

export default function ResetPasswordPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })

  async function onSubmit({ password }) {
    setServerError('')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) return setServerError(error.message)
    navigate('/', { replace: true })
  }

  if (loading) {
    return <AuthCard title="Reset your password"><p className="text-sm">Loading…</p></AuthCard>
  }

  if (!session) {
    return (
      <AuthCard title="Link expired">
        <p className="text-sm">
          This reset link is invalid or has expired.{' '}
          <Link to="/forgot-password" className="underline">Request a new one</Link>.
        </p>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField id="password" label="New password" type="password" autoComplete="new-password"
          registration={register('password')} error={errors.password} />
        <TextField id="confirm" label="Confirm password" type="password" autoComplete="new-password"
          registration={register('confirm')} error={errors.confirm} />
        {serverError && <p className="text-sm text-destructive">{serverError}</p>}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthCard>
  )
}