import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import AuthCard from './AuthCard'
import GoogleButton from './GoogleButton'
import OrDivider from './OrDivider'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter your name'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
})

export default function SignupPage() {
  const [serverError, setServerError] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [resendMessage, setResendMessage] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })

  async function onSubmit({ full_name, email, password }) {
    setServerError('')
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    })
    if (error) return setServerError(error.message)
    setSentTo(email)
  }

  async function resend() {
    setResendMessage('')
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: sentTo,
      options: { emailRedirectTo: `${window.location.origin}/login` },
    })
    if (error) {
      setResendMessage(
        error.status === 429 ? 'Too many emails sent. Try again later.' : error.message,
      )
    } else {
      setResendMessage('Email sent again.')
    }
  }

  if (sentTo) {
    return (
      <AuthCard
        title="Check your email"
        subtitle={`We sent a verification link to ${sentTo}. Click it to finish creating your account.`}
        footer={
          <Link to="/login" className="font-medium text-primary hover:underline">
            Back to log in
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Can’t find it? Check your spam folder, or send the email again.
        </p>
        <Button type="button" variant="outline" className="mt-4" onClick={resend}>
          Resend email
        </Button>
        {resendMessage && (
          <p role="status" className="mt-2 text-sm">
            {resendMessage}
          </p>
        )}
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Shop first. You can apply to sell later."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <GoogleButton label="Sign up with Google" />
      <OrDivider />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <TextField id="full_name" label="Full name" autoComplete="name"
          registration={register('full_name')} error={errors.full_name} />
        <TextField id="email" label="Email" type="email" autoComplete="email"
          registration={register('email')} error={errors.email} />
        <TextField id="password" label="Password" type="password" autoComplete="new-password"
          hint="Use at least 8 characters."
          registration={register('password')} error={errors.password} />

        {serverError && (
          <p role="alert" className="text-sm text-destructive">
            {serverError}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthCard>
  )
}