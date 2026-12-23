import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import SelectField from '@/components/form/SelectField'
import TextareaField from '@/components/form/TextareaField'
import Skeleton from '@/components/Skeleton'
import { parseBdtToMinor, priceIssues } from '@/lib/money'
import { slugify } from '@/lib/slugify'
import { useCatalogOptions } from './useCatalogOptions'

const base = {
  title: z.string().trim().min(3, 'Enter at least 3 characters').max(150, 'Keep it under 150 characters'),
  slug: z
    .string()
    .trim()
    .max(120, 'Keep it under 120 characters')
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase English letters, numbers and hyphens'),
  category_id: z.string().min(1, 'Choose a category'),
  brand_id: z.string(),
  description: z.string().trim().max(5000, 'Keep it under 5000 characters').optional(),
}

const editSchema = z.object({
  ...base,
  seo_title: z.string().trim().max(70, 'Keep it under 70 characters').optional(),
  seo_description: z.string().trim().max(160, 'Keep it under 160 characters').optional(),
})

const createSchema = z
  .object({
    ...base,
    sku: z.string().trim().min(1, 'Enter a SKU').max(64, 'Keep it under 64 characters'),
    price: z.string().trim(),
    sale_price: z.string().trim().optional(),
  })
  .superRefine((v, ctx) => {
    for (const [path, message] of Object.entries(priceIssues(v.price, v.sale_price))) {
      ctx.addIssue({ code: 'custom', path: [path], message })
    }
  })

function friendlyError(error) {
  if (error.message.includes('products_store_id_slug_key')) {
    return 'You already have a product with this address. Change the address.'
  }
  if (error.message.includes('product_variants_sku_per_store')) {
    return 'That SKU is already used in your store.'
  }
  if (error.code === '42501') return 'Your store must be active to add or edit products.'
  return error.message
}

export default function ProductDetailsForm({ mode, store, product, editable, onSaved }) {
  const isCreate = mode === 'create'
  const { categoryOptions, brandOptions, isLoading: optionsLoading } = useCatalogOptions()

  const [serverError, setServerError] = useState('')
  const [saved, setSaved] = useState(false)
  const [slugTouched, setSlugTouched] = useState(!isCreate)
  const [skuTouched, setSkuTouched] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(isCreate ? createSchema : editSchema),
    defaultValues: {
      title: product?.title ?? '',
      slug: product?.slug ?? '',
      category_id: product?.category_id ?? '',
      brand_id: product?.brand_id ?? '',
      description: product?.description ?? '',
      seo_title: product?.seo_title ?? '',
      seo_description: product?.seo_description ?? '',
      sku: '',
      price: '',
      sale_price: '',
    },
  })

  // While creating, fill the address from the title and the SKU from the address
  const title = watch('title')
  const slug = watch('slug')
  useEffect(() => {
    if (isCreate && !slugTouched) setValue('slug', slugify(title ?? ''))
  }, [isCreate, slugTouched, title, setValue])
  useEffect(() => {
    if (isCreate && !skuTouched) setValue('sku', (slug ?? '').toUpperCase().slice(0, 40))
  }, [isCreate, skuTouched, slug, setValue])

  async function onSubmit(values) {
    setServerError('')
    setSaved(false)

    const fields = {
      category_id: values.category_id,
      brand_id: values.brand_id || null,
      title: values.title,
      slug: values.slug,
      description: values.description || null,
    }

    if (isCreate) {
      const { data: created, error } = await supabase
        .from('products')
        .insert({ store_id: store.id, ...fields })
        .select('id')
        .single()
      if (error) return setServerError(friendlyError(error))

      const { error: variantError } = await supabase.from('product_variants').insert({
        product_id: created.id,
        sku: values.sku,
        title: 'Default',
        price_minor: parseBdtToMinor(values.price),
        sale_price_minor: values.sale_price ? parseBdtToMinor(values.sale_price) : null,
      })
      if (variantError) {
        // Don't leave a product without its price behind
        await supabase.from('products').delete().eq('id', created.id)
        return setServerError(friendlyError(variantError))
      }

      onSaved(created.id)
      return
    }

    const { data, error } = await supabase
      .from('products')
      .update({
        ...fields,
        seo_title: values.seo_title || null,
        seo_description: values.seo_description || null,
      })
      .eq('id', product.id)
      .select('id')
    if (error) return setServerError(friendlyError(error))
    if (!data?.length) return setServerError('This product can’t be edited right now.')

    reset(values)
    setSaved(true)
    onSaved(product.id)
  }

  if (optionsLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <fieldset disabled={!editable} className="min-w-0 space-y-4">
        <TextField id="title" label="Title" registration={register('title')} error={errors.title} />
        <TextField
          id="slug"
          label="Product address"
          hint={
            isCreate
              ? 'Used in the product link. Filled in from the title.'
              : 'Changing this changes the product link.'
          }
          registration={register('slug', { onChange: () => setSlugTouched(true) })}
          error={errors.slug}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="category_id"
            label="Category"
            options={[{ value: '', label: 'Choose a category' }, ...categoryOptions]}
            registration={register('category_id')}
            error={errors.category_id}
          />
          <SelectField
            id="brand_id"
            label="Brand (optional)"
            options={[{ value: '', label: 'No brand' }, ...brandOptions]}
            registration={register('brand_id')}
            error={errors.brand_id}
          />
        </div>

        <TextareaField
          id="description"
          label="Description"
          registration={register('description')}
          error={errors.description}
        />

        {isCreate ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              id="price"
              label="Price (৳)"
              inputMode="decimal"
              placeholder="1500"
              registration={register('price')}
              error={errors.price}
            />
            <TextField
              id="sale_price"
              label="Sale price (optional)"
              inputMode="decimal"
              registration={register('sale_price')}
              error={errors.sale_price}
            />
            <TextField
              id="sku"
              label="SKU"
              hint="Your own stock code."
              registration={register('sku', { onChange: () => setSkuTouched(true) })}
              error={errors.sku}
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id="seo_title"
              label="Search title (optional)"
              hint="Up to 70 characters."
              registration={register('seo_title')}
              error={errors.seo_title}
            />
            <TextField
              id="seo_description"
              label="Search description (optional)"
              hint="Up to 160 characters."
              registration={register('seo_description')}
              error={errors.seo_description}
            />
          </div>
        )}
      </fieldset>

      {serverError && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {serverError}
        </p>
      )}
      {saved && (
        <p role="status" className="mt-4 text-sm text-success-foreground">
          Details saved.
        </p>
      )}

      {(isCreate || editable) && (
        <Button type="submit" size="lg" className="mt-6" disabled={isSubmitting || (!isCreate && !isDirty)}>
          {isSubmitting ? 'Saving…' : isCreate ? 'Create product' : 'Save details'}
        </Button>
      )}
    </form>
  )
}