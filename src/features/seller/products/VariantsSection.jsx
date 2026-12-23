import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import TextField from '@/components/form/TextField'
import TextareaField from '@/components/form/TextareaField'
import StatusBadge from '@/components/StatusBadge'
import { formatBdt, minorToInput, parseBdtToMinor, priceIssues } from '@/lib/money'

// "Color: Red" per line becomes { Color: 'Red' }
function parseAttributes(text) {
  const attributes = {}
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines.length > 10) return { error: 'Use at most 10 attributes.' }

  for (const line of lines) {
    const colon = line.indexOf(':')
    const key = colon > 0 ? line.slice(0, colon).trim() : ''
    const value = colon > 0 ? line.slice(colon + 1).trim() : ''
    if (!key || !value) return { error: `Write each attribute like "Color: Red". Check: "${line}"` }
    if (key.length > 30 || value.length > 60) {
      return { error: 'Attribute names can be 30 characters and values 60 characters.' }
    }
    attributes[key] = value
  }
  return { attributes }
}

const formatAttributes = (attributes) =>
  Object.entries(attributes ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n')

const schema = z
  .object({
    title: z.string().trim().min(1, 'Enter a name').max(100, 'Keep it under 100 characters'),
    sku: z.string().trim().min(1, 'Enter a SKU').max(64, 'Keep it under 64 characters'),
    price: z.string().trim(),
    sale_price: z.string().trim().optional(),
    attributes: z.string().optional(),
    is_active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    for (const [path, message] of Object.entries(priceIssues(v.price, v.sale_price))) {
      ctx.addIssue({ code: 'custom', path: [path], message })
    }
    const parsed = parseAttributes(v.attributes ?? '')
    if (parsed.error) ctx.addIssue({ code: 'custom', path: ['attributes'], message: parsed.error })
  })

function VariantForm({ product, variant, nextOrder, onDone, onCancel }) {
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      title: variant?.title ?? 'Default',
      sku: variant?.sku ?? '',
      price: variant ? minorToInput(variant.price_minor) : '',
      sale_price: variant?.sale_price_minor != null ? minorToInput(variant.sale_price_minor) : '',
      attributes: formatAttributes(variant?.attributes),
      is_active: variant?.is_active ?? true,
    },
  })

  async function onSubmit(values) {
    setServerError('')
    const payload = {
      sku: values.sku,
      title: values.title,
      attributes: parseAttributes(values.attributes ?? '').attributes ?? {},
      price_minor: parseBdtToMinor(values.price),
      sale_price_minor: values.sale_price ? parseBdtToMinor(values.sale_price) : null,
      is_active: values.is_active,
    }

    const { data, error } = variant
      ? await supabase.from('product_variants').update(payload).eq('id', variant.id).select('id')
      : await supabase
          .from('product_variants')
          .insert({ product_id: product.id, sort_order: nextOrder, ...payload })
          .select('id')

    if (error) {
      return setServerError(
        error.message.includes('product_variants_sku_per_store')
          ? 'That SKU is already used in your store.'
          : error.message,
      )
    }
    if (!data?.length) return setServerError('This variant can’t be changed right now.')
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="variant-title" label="Variant name" registration={register('title')} error={errors.title} />
        <TextField id="variant-sku" label="SKU" registration={register('sku')} error={errors.sku} />
        <TextField
          id="variant-price"
          label="Price (৳)"
          inputMode="decimal"
          registration={register('price')}
          error={errors.price}
        />
        <TextField
          id="variant-sale"
          label="Sale price (optional)"
          inputMode="decimal"
          registration={register('sale_price')}
          error={errors.sale_price}
        />
      </div>

      <TextareaField
        id="variant-attributes"
        label="Attributes (optional)"
        hint="One per line, like “Color: Red” or “Size: XL”."
        registration={register('attributes')}
        error={errors.attributes}
      />

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4" {...register('is_active')} />
        Active (buyers can choose it)
      </label>

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : variant ? 'Save variant' : 'Add variant'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export default function VariantsSection({ product, variants, canEdit, canDelete, onChanged }) {
  const [editing, setEditing] = useState(null) // null | 'new' | a variant
  const [actionError, setActionError] = useState('')

  const sorted = useMemo(
    () => [...variants].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
    [variants],
  )

  async function toggleActive(v) {
    setActionError('')
    const { error } = await supabase
      .from('product_variants').update({ is_active: !v.is_active }).eq('id', v.id)
    if (error) return setActionError(error.message)
    onChanged()
  }

  async function remove(v) {
    if (!window.confirm(`Delete the variant “${v.title}”?`)) return
    setActionError('')
    const { error } = await supabase.from('product_variants').delete().eq('id', v.id)
    if (error) return setActionError(error.message)
    onChanged()
  }

  const done = () => {
    setEditing(null)
    onChanged()
  }

  return (
    <div className="space-y-4">
      {product.status === 'published' && (
        <p className="text-sm text-muted-foreground">
          This product is live. Price changes take effect right away. To remove a variant, deactivate it.
        </p>
      )}

      <ul className="divide-y rounded-md border">
        {sorted.map((v) =>
          editing && editing !== 'new' && editing.id === v.id ? (
            <li key={v.id} className="p-4">
              <VariantForm product={product} variant={v} onDone={done} onCancel={() => setEditing(null)} />
            </li>
          ) : (
            <li key={v.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{v.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  SKU {v.sku}
                  {Object.keys(v.attributes ?? {}).length > 0 &&
                    ` · ${Object.entries(v.attributes).map(([k, val]) => `${k}: ${val}`).join(' · ')}`}
                </p>
              </div>

              <p className="text-sm">
                {v.sale_price_minor != null ? (
                  <>
                    <span className="font-medium">{formatBdt(v.sale_price_minor)}</span>{' '}
                    <span className="text-muted-foreground line-through">{formatBdt(v.price_minor)}</span>
                  </>
                ) : (
                  <span className="font-medium">{formatBdt(v.price_minor)}</span>
                )}
              </p>

              <StatusBadge tone={v.is_active ? 'success' : 'neutral'}>
                {v.is_active ? 'Active' : 'Inactive'}
              </StatusBadge>

              {canEdit && (
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(v)}>
                    Edit
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => toggleActive(v)}>
                    {v.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  {canDelete && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-danger-foreground hover:bg-destructive/10"
                      onClick={() => remove(v)}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </li>
          ),
        )}
        {sorted.length === 0 && (
          <li className="p-4 text-sm text-muted-foreground">No variants yet. Add one with a price.</li>
        )}
      </ul>

      {actionError && (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      )}

      {editing === 'new' && (
        <div className="rounded-md border p-4">
          <VariantForm product={product} nextOrder={sorted.length} onDone={done} onCancel={() => setEditing(null)} />
        </div>
      )}

      {canEdit && editing === null && (
        <Button type="button" variant="outline" onClick={() => setEditing('new')}>
          Add variant
        </Button>
      )}
    </div>
  )
}