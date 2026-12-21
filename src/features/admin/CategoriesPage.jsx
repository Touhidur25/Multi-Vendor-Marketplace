import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ImageIcon, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import PageHeader from '@/components/PageHeader'
import Skeleton from '@/components/Skeleton'
import StatusBadge from '@/components/StatusBadge'
import { CATEGORY_BUCKET, publicImageUrl, removeImage } from '@/lib/storage'
import CategoryForm from './CategoryForm'

// Turns the flat list into parent-then-children order, with a depth for indenting
function flattenTree(categories) {
  const byParent = new Map()
  for (const c of categories) {
    const key = c.parent_id ?? 'root'
    if (!byParent.has(key)) byParent.set(key, [])
    byParent.get(key).push(c)
  }

  const rows = []
  const walk = (parentKey, depth, seen) => {
    for (const c of byParent.get(parentKey) ?? []) {
      if (seen.has(c.id)) continue
      rows.push({ category: c, depth })
      walk(c.id, depth + 1, new Set([...seen, c.id]))
    }
  }
  walk('root', 0, new Set())
  return rows
}

export default function CategoriesPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(null) // null | 'new' | a category
  const [actionError, setActionError] = useState('')

  const { data: categories = [], isLoading, error } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('sort_order')
        .order('name')
      if (error) throw error
      return data
    },
  })

  const rows = useMemo(() => flattenTree(categories), [categories])
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-categories'] })

  function startEditing(target) {
    setEditing(target)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function toggleActive(c) {
    setActionError('')
    const { error } = await supabase
      .from('categories')
      .update({ is_active: !c.is_active })
      .eq('id', c.id)
    if (error) return setActionError(error.message)
    refresh()
  }

  async function remove(c) {
    if (!window.confirm(`Delete "${c.name}"? This can’t be undone.`)) return
    setActionError('')
    const { error } = await supabase.from('categories').delete().eq('id', c.id)
    if (error) {
      return setActionError(
        error.code === '23503'
          ? 'This category still has sub-categories or products. Move them first, or deactivate it instead.'
          : error.message,
      )
    }
    await removeImage(CATEGORY_BUCKET, c.image_path)
    refresh()
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader
        title="Categories"
        description="Organise the catalog. Only active categories are visible to buyers."
        actions={
          editing === null && (
            <Button type="button" onClick={() => startEditing('new')}>
              <Plus className="size-4" aria-hidden="true" />
              Add category
            </Button>
          )
        }
      />

      {editing !== null && (
        <section className="rounded-lg border bg-card p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold">
            {editing === 'new' ? 'New category' : `Edit ${editing.name}`}
          </h2>
          <CategoryForm
            key={editing === 'new' ? 'new' : editing.id}
            category={editing === 'new' ? null : editing}
            categories={categories}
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
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
          No categories yet. Add your first one to start organising the catalog.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card shadow-sm">
          {rows.map(({ category: c, depth }) => {
            const image = publicImageUrl(CATEGORY_BUCKET, c.image_path)
            return (
              <li
                key={c.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
                style={{ paddingLeft: 16 + depth * 28 }}
              >
                <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted">
                  {image ? (
                    <img src={image} alt="" className="size-full object-cover" />
                  ) : (
                    <ImageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    /{c.slug} · order {c.sort_order}
                  </p>
                </div>

                <StatusBadge tone={c.is_active ? 'success' : 'neutral'}>
                  {c.is_active ? 'Active' : 'Inactive'}
                </StatusBadge>

                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => startEditing(c)}>
                    Edit
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => toggleActive(c)}>
                    {c.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-danger-foreground hover:bg-destructive/10"
                    onClick={() => remove(c)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}