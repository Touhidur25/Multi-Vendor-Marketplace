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
import Notice from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/tones'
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

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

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

  const isSeller = roles.includes('seller')
  const inReview = application && ['submitted', 'under_review'].includes(application.status)

  let content
  if (isLoading) {
    content = (
      <div className="space-y-3">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  } else if (error) {
    content = <Notice tone="danger" title="Couldn’t load your application">{error.message}</Notice>
  } else if (isSeller) {
    content = (
      <div className="space-y-4">
        <Notice tone="success" title="Your seller account is active">
          You can now list products and manage orders.
        </Notice>
        <Link to="/seller" className={buttonVariants()}>
          Go to seller dashboard
        </Link>
      </div>
    )
  } else if (inReview) {
    content = (
      <Notice tone="warning" title="Your application is under review">
        {application.business_name}, submitted on{' '}
        {new Date(application.submitted_at).toLocaleDateString()}. We’ll update this page when our team
        has decided.
      </Notice>
    )
  } else {
    content = (
      <>
        {application?.status === 'rejected' && (
          <Notice tone="danger" title="Your last application was not approved" className="mb-6">
            <p>Reason: {application.rejection_reason}</p>
            <p className="mt-1">Update your details below and submit again.</p>
          </Notice>
        )}
        <ApplicationForm existing={application} onSubmitted={handleSubmitted} />
      </>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <PageHeader
        title="Become a seller"
        description="Tell us about your business. Our team reviews every application before you can list products."
        actions={
          application && !isSeller ? (
            <StatusBadge tone={STATUS_TONE[application.status]}>
              {STATUS_LABEL[application.status]}
            </StatusBadge>
          ) : null
        }
      />
      <div className="rounded-lg border bg-card p-6 shadow-sm">{content}</div>
    </div>
  )
}