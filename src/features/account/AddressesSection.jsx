import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import { useAuth } from '@/features/auth/useAuth'

const schema = z.object({
  label: z.string().trim().optional(),
  recipient_name: z.string().trim().min(2, 'Enter the recipient’s name'),
  phone: z.string().trim().min(6, 'Enter a phone number'),
  region: z.string().trim().optional(),
  city: z.string().trim().min(2, 'Enter a city or district'),
  address_line1: z.string().trim().min(3, 'Enter the street address'),
  address_line2: z.string().trim().optional(),
  postal_code: z.string().trim().optional(),
  is_default: z.boolean(),
})

const BLANK = {
  label: '', recipient_name: '', phone: '', region: '', city: '',
  address_line1: '', address_line2: '', postal_code: '', is_default: false,
}

const orNull = (v) => (v ? v : null)

export default function AddressesSection() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = ['addresses', user.id]
  const [showForm, setShowForm] = useState(false)
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')

  const { data: addresses = [], isLoading, error } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_addresses')
        .select('*')
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true })
      if (error) throw error
      return data
    },
  })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: BLANK })

  const refresh = () => queryClient.invalidateQueries({ queryKey })

  async function onSubmit(values) {
    setFormError('')
    const { error } = await supabase.from('user_addresses').insert({
      label: orNull(values.label),
      recipient_name: values.recipient_name,
      phone: values.phone,
      region: orNull(values.region),
      city: values.city,
      address_line1: values.address_line1,
      address_line2: orNull(values.address_line2),
      postal_code: orNull(values.postal_code),
      is_default: values.is_default,
    })
    if (error) return setFormError(error.message)
    reset(BLANK)
    setShowForm(false)
    refresh()
  }

  async function makeDefault(id) {
    setActionError('')
    const { error } = await supabase.from('user_addresses').update({ is_default: true }).eq('id', id)
    if (error) return setActionError(error.message)
    refresh()
  }

  async function remove(id) {
    if (!window.confirm('Delete this address?')) return
    setActionError('')
    const { error } = await supabase.from('user_addresses').delete().eq('id', id)
    if (error) return setActionError(error.message)
    refresh()
  }

  return (
    <div>
      {isLoading && <p className="text-sm text-muted-foreground">Loading addresses…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}

      {!isLoading && !error && addresses.length === 0 && !showForm && (
        <p className="text-sm text-muted-foreground">
          You haven’t saved an address yet. Add one to check out faster.
        </p>
      )}

      <ul className="space-y-3">
        {addresses.map((a) => (
          <li key={a.id} className="flex flex-col gap-3 rounded-md border bg-background p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="text-sm">
              <p className="font-medium">
                {a.recipient_name}
                {a.label && <span className="font-normal text-muted-foreground"> · {a.label}</span>}
                {a.is_default && (
                  <span className="ml-2 rounded bg-secondary px-2 py-0.5 text-xs font-medium text-primary">
                    Default
                  </span>
                )}
              </p>
              <p className="text-muted-foreground">
                {[a.address_line1, a.address_line2, a.city, a.region, a.postal_code].filter(Boolean).join(', ')}
              </p>
              <p className="text-muted-foreground">{a.phone}</p>
            </div>
            <div className="flex gap-2">
              {!a.is_default && (
                <Button type="button" variant="outline" size="sm" onClick={() => makeDefault(a.id)}>
                  Make default
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={() => remove(a.id)}>
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {actionError && <p role="alert" className="mt-3 text-sm text-destructive">{actionError}</p>}

      {showForm ? (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4 rounded-md border bg-background p-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="addr-label" label="Label" hint="For example, Home or Office"
              registration={register('label')} error={errors.label} />
            <TextField id="addr-recipient" label="Recipient name" autoComplete="name"
              registration={register('recipient_name')} error={errors.recipient_name} />
            <TextField id="addr-phone" label="Phone" type="tel" autoComplete="tel"
              registration={register('phone')} error={errors.phone} />
            <TextField id="addr-region" label="Division"
              registration={register('region')} error={errors.region} />
            <TextField id="addr-city" label="City or district"
              registration={register('city')} error={errors.city} />
            <TextField id="addr-postal" label="Postal code"
              registration={register('postal_code')} error={errors.postal_code} />
          </div>
          <TextField id="addr-line1" label="Street address"
            registration={register('address_line1')} error={errors.address_line1} />
          <TextField id="addr-line2" label="Apartment, floor or landmark (optional)"
            registration={register('address_line2')} error={errors.address_line2} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" {...register('is_default')} />
            Use as my default address
          </label>

          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}

          <div className="flex gap-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save address'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => { reset(BLANK); setShowForm(false) }}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" variant="outline" className="mt-4" onClick={() => setShowForm(true)}>
          Add address
        </Button>
      )}
    </div>
  )
}