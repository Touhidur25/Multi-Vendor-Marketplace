export const childrenOf = (categories, parentId) =>
  categories.filter((c) => (c.parent_id ?? null) === (parentId ?? null))

// The category itself plus every category below it
export function descendantIds(categories, rootId) {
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
  return [...ids]
}

// Root first, the category itself last
export function pathTo(categories, id) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const chain = []
  let current = byId.get(id)
  let guard = 0
  while (current && guard < 10) {
    chain.unshift(current)
    current = byId.get(current.parent_id)
    guard += 1
  }
  return chain
}

export const categoryLabel = (categories, category) =>
  pathTo(categories, category.id).map((c) => c.name).join(' › ')