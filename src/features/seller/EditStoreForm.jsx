import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import TextareaField from '@/components/form/TextareaField'
import ImageUploader from '@/components/form/ImageUploader'
import {
  MAX_BANNER_BYTES,
  MAX_IMAGE_BYTES,
  STORE_BUCKET,
  publicImageUrl,
  removeImage,
  uploadImage,
} from '@/lib/storage'

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your store name').max(80, 'Keep it under 80 characters'),
  description: z.string().trim().max(1000, 'Keep it under 1000 characters').optional(),
  contact_email: z.string().trim().email('Enter a valid email').or(z.literal('')),
  contact_phone: z.string().trim().optional(),
  return_policy: z.string().trim().max(2000, 'Keep it under 2000 characters').optional(),
  shipping_policy: z.string().trim().max(2000, 'Keep it under 2000 characters').optional(),
})

const NO_CHANGE = { file: null, removed: false }

export default function EditStoreForm({ store, onSaved }) {
  const [logo, setLogo] = useState(NO_CHANGE)
  const [banner, setBanner] = useState(NO_CHANGE)
  const [serverError, setServerError] = useState('')
  const [saved, setSaved] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: store.name,
      description: store.description ?? '',
      contact_email: store.contact_email ?? '',
      contact_phone: store.contact_phone ?? '',
      return_policy: store.return_policy ?? '',
      shipping_policy: store.shipping_policy ?? '',
    },
  })

  const imagesChanged = Boolean(logo.file || logo.removed || banner.file || banner.removed)

  async function onSubmit(values) {
    setServerError('')
    setSaved(false)
    const uploaded = []

    try {
      let logoPath = store.logo_path
      let bannerPath = store.banner_path

      if (logo.file) {
        logoPath = await uploadImage(STORE_BUCKET, store.id, logo.file, MAX_IMAGE_BYTES)
        uploaded.push(logoPath)
      } else if (logo.removed) {
        logoPath = null
      }

      if (banner.file) {
        bannerPath = await uploadImage(STORE_BUCKET, store.id, banner.file, MAX_BANNER_BYTES)
        uploaded.push(bannerPath)
      } else if (banner.removed) {
        bannerPath = null
      }

      const { error } = await supabase
        .from('stores')
        .update({
          name: values.name,
          description: values.description || null,
          contact_email: values.contact_email || null,
          contact_phone: values.contact_phone || null,
          return_policy: values.return_policy || null,
          shipping_policy: values.shipping_policy || null,
          logo_path: logoPath,
          banner_path: bannerPath,
        })
        .eq('id', store.id)
      if (error) throw error

      // The row is saved, so images it no longer uses can go
      if (store.logo_path && store.logo_path !== logoPath) {
        await removeImage(STORE_BUCKET, store.logo_path)
      }
      if (store.banner_path && store.banner_path !== bannerPath) {
        await removeImage(STORE_BUCKET, store.banner_path)
      }

      reset(values)
      setLogo(NO_CHANGE)
      setBanner(NO_CHANGE)
      setSaved(true)
      onSaved()
    } catch (err) {
      // Don't leave orphan uploads behind when saving failed
      for (const path of uploaded) await removeImage(STORE_BUCKET, path)
      setServerError(err.message)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Store details</h2>

        <div className="rounded-md border bg-background p-3 text-sm">
          <p className="text-muted-foreground">Store address</p>
          <p className="font-medium">/store/{store.slug}</p>
          <p className="text-xs text-muted-foreground">
            The address can’t be changed after the store is created.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="name" label="Store name" registration={register('name')} error={errors.name} />
          <TextField
            id="contact_phone"
            label="Contact phone"
            type="tel"
            registration={register('contact_phone')}
            error={errors.contact_phone}
          />
          <TextField
            id="contact_email"
            label="Contact email"
            type="email"
            registration={register('contact_email')}
            error={errors.contact_email}
          />
        </div>

        <TextareaField
          id="description"
          label="About your store"
          registration={register('description')}
          error={errors.description}
        />
      </section>

      <section className="space-y-6">
        <h2 className="text-lg font-semibold">Branding</h2>
        <ImageUploader
          key={`logo-${store.logo_path ?? 'none'}`}
          id="logo"
          label="Logo"
          hint="Square works best. JPG, PNG or WebP, up to 2 MB."
          currentUrl={publicImageUrl(STORE_BUCKET, store.logo_path)}
          maxBytes={MAX_IMAGE_BYTES}
          onChange={setLogo}
        />
        <ImageUploader
          key={`banner-${store.banner_path ?? 'none'}`}
          id="banner"
          label="Banner"
          hint="A wide image shown at the top of your store. JPG, PNG or WebP, up to 3 MB."
          currentUrl={publicImageUrl(STORE_BUCKET, store.banner_path)}
          maxBytes={MAX_BANNER_BYTES}
          wide
          onChange={setBanner}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Policies</h2>
        <TextareaField
          id="shipping_policy"
          label="Shipping policy"
          hint="Delivery areas, how long it takes, who pays."
          registration={register('shipping_policy')}
          error={errors.shipping_policy}
        />
        <TextareaField
          id="return_policy"
          label="Return policy"
          hint="How many days buyers have and what you accept back."
          registration={register('return_policy')}
          error={errors.return_policy}
        />
      </section>

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-success-foreground">
          Store saved.
        </p>
      )}

      <Button type="submit" size="lg" disabled={isSubmitting || (!isDirty && !imagesChanged)}>
        {isSubmitting ? 'Saving…' : 'Save changes'}
      </Button>
    </form>
  )
}