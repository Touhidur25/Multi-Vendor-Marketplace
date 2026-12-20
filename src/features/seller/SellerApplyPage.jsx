import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button, buttonVariants } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import SelectField from '@/components/form/SelectField'
import TextareaField from '@/components/form/TextareaField'
import { useAuth } from '@/features/auth/useAuth'

const schema = z.object({
  business_name: z.string().trim().min(2, 'Enter your business name'),
  business_type: z.enum(['individual', 'company']),
  contact_phone: z.string().trim().min(6, 'Enter a contact phone number'),
  business_address: z.string().trim().min(5, 'Enter your business address'),
  trade_license_no: z.string().trim().optional(),
  about: z.string().trim().optional(),
})

const TYPES = [
  { value: 'individual', label: 'Individual' },
  { value: 'company', label: 'Registered company' },
]

function ApplicationForm({ existing, onSubmitted }) {
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      business_name: existing?.business_name ?? '',
      business_type: existing?.business_type ?? 'individual',
      contact_phone: existing?.contact_phone ?? '',
      business_address: existing?.business_address ?? '',
      trade_license_no: existing?.trade_license_no ?? '',
      about: existing?.about ?? '',
    },
  })

  async function onSubmit(values) {
    setServerError('')
    const payload = {
      ...values,
      trade_license_no: values.trade_license_no || null,
      about: values.about || null,
    }

    const { error: saveError } = existing
      ? await supabase.from('seller_profiles').update(payload).eq('id', existing.id)
      : await supabase.from('seller_profiles').insert(payload)
    if (saveError) return setServerError(saveError.message)

    const { error: submitError } = await supabase.rpc('submit_seller_application')
    if (submitError) return setServerError(submitError.message)

    onSubmitted()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="business_name" label="Business or shop name"
          registration={register('business_name')} error={errors.business_name} />
        <SelectField id="business_type" label="Business type" options={TYPES}
          registration={register('business_type')} error={errors.business_type} />
        <TextField id="contact_phone" label="Contact phone" type="tel"
          registration={register('contact_phone')} error={errors.contact_phone} />
        <TextField id="trade_license_no" label="Trade license number (optional)"
          hint="Registered companies should add this."
          registration={register('trade_license_no')} error={errors.trade_license_no} />
      </div>
      <TextareaField id="business_address" label="Business address"
        registration={register('business_address')} error={errors.business_address} />
      <TextareaField id="about" label="What will you sell? (optional)"
        hint="A few lines help our team review your application faster."
        registration={register('about')} error={errors.about} />

      {serverError && <p role="alert" className="text-sm text-destructive">{serverError}</p>}

      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? 'Submitting…' : 'Submit application'}
      </Button>
    </form>
  )
}

export default function SellerApplyPage() {
  const { user, roles, refreshAccount } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = ['seller-application', user.id]

  const { data: application, isLoading, error } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('seller_profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  function handleSubmitted() {
    queryClient.invalidateQueries({ queryKey })
    refreshAccount()
  }

  let content
  if (isLoading) {
    content = <p className="text-sm text-muted-foreground">Loading…</p>
  } else if (error) {
    content = <p role="alert" className="text-sm text-destructive">{error.message}</p>
  } else if (roles.includes('seller')) {
    content = (
      <div className="space-y-4">
        <p>Your seller account is active.</p>
        <Link to="/seller" className={buttonVariants()}>Go to seller dashboard</Link>
      </div>
    )
  } else if (application && ['submitted', 'under_review'].includes(application.status)) {
    content = (
      <div className="space-y-2 rounded-md border bg-background p-4">
        <p className="font-medium">Your application is under review</p>
        <p className="text-sm text-muted-foreground">
          {application.business_name}, submitted on{' '}
          {new Date(application.submitted_at).toLocaleDateString()}. We’ll update this page when our team has decided.
        </p>
      </div>
    )
  } else {
    content = (
      <>
        {application?.status === 'rejected' && (
          <div role="alert" className="mb-6 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">Your last application was not approved</p>
            <p className="mt-1 text-muted-foreground">Reason: {application.rejection_reason}</p>
            <p className="mt-1 text-muted-foreground">Update your details below and submit again.</p>
          </div>
        )}
        <ApplicationForm existing={application} onSubmitted={handleSubmitted} />
      </>
    )
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">Become a seller</h1>
      <p className="mt-2 text-muted-foreground">
        Tell us about your business. Our team reviews every application before you can list products.
      </p>
      <div className="mt-8 rounded-lg border bg-card p-6">{content}</div>
    </div>
  )
}