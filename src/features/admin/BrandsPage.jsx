import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { slugify } from '@/lib/slugify'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80, 'Keep it under 80 characters'),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase English letters, numbers and hyphens'),
  is_active: z.boolean(),
})

function BrandForm({ brand, onDone, onCancel }) {
  const [serverError, setServerError] = useState('')
  const [slugTouched, setSlugTouched] = useState(Boolean(brand))

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: brand?.name ?? '',
      slug: brand?.slug ?? '',
      is_active: brand?.is_active ?? true,
    },
  })

  const name = watch('name')
  useEffect(() => {
    if (!slugTouched) setValue('slug', slugify(name ?? ''))
  }, [name, slugTouched, setValue])

  async function onSubmit(values) {
    setServerError('')
    const { error } = brand
      ? await supabase.from('brands').update(values).eq('id', brand.id)
      : await supabase.from('brands').insert(values)

    if (error) {
      return setServerError(
        error.code === '23505' ? 'That name or slug is already used.' : error.message,
      )
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="brand-name" label="Name" registration={register('name')} error={errors.name} />
        <TextField
          id="brand-slug"
          label="Slug"
          hint="English letters, numbers and hyphens only."
          registration={register('slug', { onChange: () => setSlugTouched(true) })}
          error={errors.slug}
        />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4" {...register('is_active')} />
        Active (visible to buyers)
      </label>

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : brand ? 'Save changes' : 'Add brand'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export default function BrandsPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(null) // null | 'new' | a brand
  const [actionError, setActionError] = useState('')

  const { data: brands = [], isLoading, error } = useQuery({
    queryKey: ['admin-brands'],
    queryFn: async () => {
      const { data, error } = await supabase.from('brands').select('*').order('name')
      if (error) throw error
      return data
    },
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-brands'] })

  async function toggleActive(b) {
    setActionError('')
    const { error } = await supabase.from('brands').update({ is_active: !b.is_active }).eq('id', b.id)
    if (error) return setActionError(error.message)
    refresh()
  }

  async function remove(b) {
    if (!window.confirm(`Delete "${b.name}"? This can’t be undone.`)) return
    setActionError('')
    const { error } = await supabase.from('brands').delete().eq('id', b.id)
    if (error) {
      return setActionError(
        error.code === '23503'
          ? 'Products still use this brand. Deactivate it instead.'
          : error.message,
      )
    }
    refresh()
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader
        title="Brands"
        description="Brands that products can belong to. Only active brands are visible to buyers."
        actions={
          editing === null && (
            <Button type="button" onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden="true" />
              Add brand
            </Button>
          )
        }
      />

      {editing !== null && (
        <section className="rounded-lg border bg-card p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold">
            {editing === 'new' ? 'New brand' : `Edit ${editing.name}`}
          </h2>
          <BrandForm
            key={editing === 'new' ? 'new' : editing.id}
            brand={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null)
              refresh()
            }}
            onCancel={() => setEditing(null)}
          />
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-danger-foreground">
          {actionError}
        </p>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : brands.length === 0 ? (
        <p className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
          No brands yet. Add one when products need it.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card shadow-sm">
          {brands.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{b.name}</p>
                <p className="truncate text-xs text-muted-foreground">/{b.slug}</p>
              </div>

              <StatusBadge tone={b.is_active ? 'success' : 'neutral'}>
                {b.is_active ? 'Active' : 'Inactive'}
              </StatusBadge>

              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(b)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  Edit
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => toggleActive(b)}>
                  {b.is_active ? 'Deactivate' : 'Activate'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger-foreground hover:bg-destructive/10"
                  onClick={() => remove(b)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}