import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import SelectField from '@/components/form/SelectField'
import { useAuth } from '@/features/auth/useAuth'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter your name'),
  phone: z.string().trim().optional(),
  preferred_language: z.enum(['en', 'bn']),
})

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'bn', label: 'বাংলা' },
]

export default function ProfileForm() {
  const { user, profile, refreshAccount } = useAuth()
  const [message, setMessage] = useState({ type: '', text: '' })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      preferred_language: profile?.preferred_language ?? 'en',
    },
  })

  async function onSubmit(values) {
    setMessage({ type: '', text: '' })
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: values.full_name,
        phone: values.phone || null,
        preferred_language: values.preferred_language,
      })
      .eq('id', profile.id)

    if (error) return setMessage({ type: 'error', text: error.message })
    await refreshAccount()
    reset(values)
    setMessage({ type: 'success', text: 'Profile saved.' })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="full_name" label="Full name" autoComplete="name"
          registration={register('full_name')} error={errors.full_name} />
        <TextField id="phone" label="Phone" type="tel" autoComplete="tel"
          registration={register('phone')} error={errors.phone} />
        <TextField id="email" label="Email" value={user.email} disabled readOnly
          hint="Your login email can’t be changed here." />
        <SelectField id="preferred_language" label="Language" options={LANGUAGES}
          registration={register('preferred_language')} error={errors.preferred_language} />
      </div>

      {message.text && (
        <p role={message.type === 'error' ? 'alert' : 'status'}
          className={message.type === 'error' ? 'text-sm text-destructive' : 'text-sm text-primary'}>
          {message.text}
        </p>
      )}

      <Button type="submit" disabled={isSubmitting || !isDirty}>
        {isSubmitting ? 'Saving…' : 'Save changes'}
      </Button>
    </form>
  )
}