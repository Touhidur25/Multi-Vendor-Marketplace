import { useEffect, useMemo, useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import TextField from '@/components/form/TextField'
import SelectField from '@/components/form/SelectField'
import TextareaField from '@/components/form/TextareaField'
import { slugify } from '@/lib/slugify'
import {
  CATEGORY_BUCKET,
  publicImageUrl,
  removeImage,
  uploadImage,
  validateImage,
} from '@/lib/storage'

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(80, 'Keep it under 80 characters'),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase English letters, numbers and hyphens'),
  parent_id: z.string(),
  description: z.string().trim().optional(),
  sort_order: z.coerce.number().int('Whole numbers only').min(0).max(9999),
  is_active: z.boolean(),
})

// A category can't become a child of itself or of one of its own children
function descendantIds(categories, rootId) {
  const ids = new Set([rootId])
  let grew = true
  while (grew) {
    grew = false
    for (const c of categories) {
      if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) {
        ids.add(c.id)
        grew = true
      }
    }
  }
  return ids
}

export default function CategoryForm({ category, categories, onDone, onCancel }) {
  const [serverError, setServerError] = useState('')
  const [slugTouched, setSlugTouched] = useState(Boolean(category))
  const [file, setFile] = useState(null)
  const [fileError, setFileError] = useState('')
  const [removeExisting, setRemoveExisting] = useState(false)
  const [preview, setPreview] = useState(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: category?.name ?? '',
      slug: category?.slug ?? '',
      parent_id: category?.parent_id ?? '',
      description: category?.description ?? '',
      sort_order: category?.sort_order ?? 0,
      is_active: category?.is_active ?? true,
    },
  })

  // Fill the slug from the name until the admin edits the slug by hand
  const name = watch('name')
  useEffect(() => {
    if (!slugTouched) setValue('slug', slugify(name ?? ''))
  }, [name, slugTouched, setValue])

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const parentOptions = useMemo(() => {
    const blocked = category ? descendantIds(categories, category.id) : new Set()
    return [
      { value: '', label: 'None (top level)' },
      ...categories.filter((c) => !blocked.has(c.id)).map((c) => ({ value: c.id, label: c.name })),
    ]
  }, [categories, category])

  const existingUrl = removeExisting ? null : publicImageUrl(CATEGORY_BUCKET, category?.image_path)
  const shownImage = preview ?? existingUrl

  function onFileChange(e) {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return

    const problem = validateImage(picked)
    if (problem) {
      setFileError(problem)
      return
    }
    setFileError('')
    setFile(picked)
    setRemoveExisting(false)
  }

  function clearImage() {
    setFile(null)
    setFileError('')
    if (category?.image_path) setRemoveExisting(true)
  }

  async function onSubmit(values) {
    setServerError('')
    let newPath = null

    try {
      if (file) newPath = await uploadImage(CATEGORY_BUCKET, 'categories', file)

      const payload = {
        name: values.name,
        slug: values.slug,
        parent_id: values.parent_id || null,
        description: values.description || null,
        sort_order: values.sort_order,
        is_active: values.is_active,
      }
      if (newPath) payload.image_path = newPath
      else if (removeExisting) payload.image_path = null

      const { error } = category
        ? await supabase.from('categories').update(payload).eq('id', category.id)
        : await supabase.from('categories').insert(payload)
      if (error) throw error

      // The row is saved, so the image it used to point at can go
      if (category?.image_path && (newPath || removeExisting)) {
        await removeImage(CATEGORY_BUCKET, category.image_path)
      }
      onDone()
    } catch (err) {
      // Don't leave an orphan upload behind when saving failed
      if (newPath) await removeImage(CATEGORY_BUCKET, newPath)
      setServerError(err.code === '23505' ? 'That slug is already used. Choose another.' : err.message)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="cat-name" label="Name" registration={register('name')} error={errors.name} />
        <TextField
          id="cat-slug"
          label="Slug"
          hint="Used in the web address. English letters, numbers and hyphens only."
          registration={register('slug', { onChange: () => setSlugTouched(true) })}
          error={errors.slug}
        />
        <SelectField
          id="cat-parent"
          label="Parent category"
          options={parentOptions}
          registration={register('parent_id')}
          error={errors.parent_id}
        />
        <TextField
          id="cat-order"
          label="Sort order"
          type="number"
          min={0}
          hint="Smaller numbers appear first."
          registration={register('sort_order')}
          error={errors.sort_order}
        />
      </div>

      <TextareaField
        id="cat-description"
        label="Description (optional)"
        registration={register('description')}
        error={errors.description}
      />

      <div className="space-y-2">
        <Label htmlFor="cat-image">Image (optional)</Label>
        <div className="flex items-center gap-4">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted">
            {shownImage ? (
              <img src={shownImage} alt="" className="size-full object-cover" />
            ) : (
              <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-2 text-sm">
            <input
              id="cat-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onFileChange}
              className="block text-sm"
            />
            <p className="text-muted-foreground">JPG, PNG or WebP, up to 2 MB.</p>
            {shownImage && (
              <Button type="button" variant="ghost" size="sm" onClick={clearImage}>
                Remove image
              </Button>
            )}
          </div>
        </div>
        {fileError && (
          <p role="alert" className="text-sm text-destructive">
            {fileError}
          </p>
        )}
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
          {isSubmitting ? 'Saving…' : category ? 'Save changes' : 'Add category'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}