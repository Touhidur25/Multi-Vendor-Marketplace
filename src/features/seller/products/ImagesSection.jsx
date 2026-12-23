import { useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  MAX_BANNER_BYTES,
  PRODUCT_BUCKET,
  publicImageUrl,
  removeImage,
  uploadImage,
} from '@/lib/storage'

const MAX_IMAGES = 8

export default function ImagesSection({ product, images, storeId, canEdit, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const sorted = useMemo(
    () => [...images].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
    [images],
  )

  async function add(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError('')
    setBusy(true)
    let path = null
    try {
      path = await uploadImage(PRODUCT_BUCKET, storeId, file, MAX_BANNER_BYTES)
      const { error } = await supabase
        .from('product_images')
        .insert({ product_id: product.id, path, sort_order: sorted.length })
      if (error) throw error
      onChanged()
    } catch (err) {
      if (path) await removeImage(PRODUCT_BUCKET, path) // don't leave an orphan file
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(image) {
    if (!window.confirm('Remove this image?')) return
    setError('')
    setBusy(true)
    const { error } = await supabase.from('product_images').delete().eq('id', image.id)
    if (error) {
      setBusy(false)
      return setError(error.message)
    }
    await removeImage(PRODUCT_BUCKET, image.path)
    setBusy(false)
    onChanged()
  }

  async function move(index, delta) {
    const target = index + delta
    if (target < 0 || target >= sorted.length) return

    const next = [...sorted]
    ;[next[index], next[target]] = [next[target], next[index]]

    setError('')
    setBusy(true)
    const results = await Promise.all(
      next.map((img, i) =>
        img.sort_order === i
          ? null
          : supabase.from('product_images').update({ sort_order: i }).eq('id', img.id),
      ),
    )
    setBusy(false)

    const failed = results.find((r) => r?.error)
    if (failed) return setError(failed.error.message)
    onChanged()
  }

  async function saveAlt(image, value) {
    const text = value.trim()
    if (text === (image.alt_text ?? '')) return
    const { error } = await supabase
      .from('product_images').update({ alt_text: text || null }).eq('id', image.id)
    if (error) return setError(error.message)
    onChanged()
  }

  return (
    <div className="space-y-4">
      {!canEdit && (
        <p className="text-sm text-muted-foreground">
          Images can be changed while the product is a draft or rejected.
        </p>
      )}

      {sorted.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          No images yet. The first image is the main one buyers see.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {sorted.map((img, i) => (
            <li key={img.id} className="space-y-2 rounded-md border p-3">
              <div className="relative aspect-square overflow-hidden rounded-md bg-muted">
                <img
                  src={publicImageUrl(PRODUCT_BUCKET, img.path)}
                  alt={img.alt_text ?? ''}
                  className="size-full object-cover"
                />
                {i === 0 && (
                  <span className="absolute left-2 top-2 rounded bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                    Main image
                  </span>
                )}
              </div>

              {canEdit && (
                <>
                  <div>
                    <Label htmlFor={`alt-${img.id}`} className="text-xs text-muted-foreground">
                      Describe the image
                    </Label>
                    <input
                      id={`alt-${img.id}`}
                      defaultValue={img.alt_text ?? ''}
                      maxLength={200}
                      onBlur={(e) => saveAlt(img, e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                  <div className="flex gap-1">
                    <Button type="button" variant="outline" size="sm" disabled={busy || i === 0} onClick={() => move(i, -1)}>
                      Move up
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy || i === sorted.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      Move down
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      className="ml-auto text-danger-foreground hover:bg-destructive/10"
                      onClick={() => remove(img)}
                    >
                      Remove
                    </Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {canEdit && (
        <div className="space-y-1">
          <Label htmlFor="add-image">Add an image</Label>
          <input
            id="add-image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || sorted.length >= MAX_IMAGES}
            onChange={add}
            className="block text-sm"
          />
          <p className="text-sm text-muted-foreground">
            {sorted.length} of {MAX_IMAGES} images. JPG, PNG or WebP, up to 3 MB each.
          </p>
        </div>
      )}
    </div>
  )
}