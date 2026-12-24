import { useEffect } from 'react'

export function useDocumentTitle(title, description) {
  useEffect(() => {
    if (!title) return undefined

    const previousTitle = document.title
    document.title = title

    let meta = document.querySelector('meta[name="description"]')
    const created = !meta
    const previousDescription = meta?.getAttribute('content') ?? ''

    if (description) {
      if (!meta) {
        meta = document.createElement('meta')
        meta.setAttribute('name', 'description')
        document.head.appendChild(meta)
      }
      meta.setAttribute('content', description)
    }

    return () => {
      document.title = previousTitle
      if (description && meta) {
        if (created) meta.remove()
        else meta.setAttribute('content', previousDescription)
      }
    }
  }, [title, description])
}