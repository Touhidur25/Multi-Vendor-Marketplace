import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import TextareaField from '@/components/form/TextareaField'
import { slugify } from '@/lib/slugify'

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your store name').max(80, 'Keep it under 80 characters'),
  slug: z
    .string()
    .trim()
    .min(2, 'Enter a store address')
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase English letters, numbers and hyphens'),
  description: z.string().trim().max(1000, 'Keep it under 1000 characters').optional(),
  contact_email: z.string().trim().email('Enter a valid email').or(z.literal('')),
  contact_phone: z.string().trim().optional(),
})

export default function CreateStoreForm({ onCreated }) {
  const [serverError, setServerError] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', slug: '', description: '', contact_email: '', contact_phone: '' },
  })

  const name = watch('name')
  useEffect(() => {
    if (!slugTouched) setValue('slug', slugify(name ?? ''))
  }, [name, slugTouched, setValue])

  async function onSubmit(values) {
    setServerError('')
    const { error } = await supabase.from('stores').insert({
      name: values.name,
      slug: values.slug,
      description: values.description || null,
      contact_email: values.contact_email || null,
      contact_phone: values.contact_phone || null,
    })

    if (error) {
      if (error.message.includes('stores_slug_key')) {
        return setServerError('That store address is taken. Try another.')
      }
      if (error.message.includes('stores_one_open_store_per_owner')) {
        return setServerError('You already have a store.')
      }
      if (error.code === '42501') {
        return setServerError('Only approved sellers can open a store.')
      }
      return setServerError(error.message)
    }
    onCreated()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="store-name" label="Store name" registration={register('name')} error={errors.name} />
        <TextField
          id="store-slug"
          label="Store address"
          hint="Becomes /store/your-address. You can’t change it later."
          registration={register('slug', { onChange: () => setSlugTouched(true) })}
          error={errors.slug}
        />
        <TextField
          id="store-email"
          label="Contact email (optional)"
          type="email"
          registration={register('contact_email')}
          error={errors.contact_email}
        />
        <TextField
          id="store-phone"
          label="Contact phone (optional)"
          type="tel"
          registration={register('contact_phone')}
          error={errors.contact_phone}
        />
      </div>

      <TextareaField
        id="store-description"
        label="About your store (optional)"
        registration={register('description')}
        error={errors.description}
      />

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? 'Creating…' : 'Create store'}
      </Button>
    </form>
  )
}