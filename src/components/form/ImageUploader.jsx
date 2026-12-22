import { useEffect, useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { validateImage } from '@/lib/storage'


export default function ImageUploader({ id, label, hint, currentUrl, maxBytes, wide = false, onChange }) {
  const [file, setFile] = useState(null)
  const [removed, setRemoved] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function pick(e) {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return

    const problem = validateImage(picked, maxBytes)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    setFile(picked)
    setRemoved(false)
    onChange({ file: picked, removed: false })
  }

  function clear() {
    const willRemove = Boolean(currentUrl)
    setFile(null)
    setError('')
    setRemoved(willRemove)
    onChange({ file: null, removed: willRemove })
  }

  const shown = preview ?? (removed ? null : currentUrl)

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={cn(
            'grid shrink-0 place-items-center overflow-hidden rounded-md border bg-muted',
            wide ? 'h-24 w-48' : 'size-24',
          )}
        >
          {shown ? (
            <img src={shown} alt="" className="size-full object-cover" />
          ) : (
            <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="space-y-2 text-sm">
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={pick}
            className="block text-sm"
          />
          <p className="text-muted-foreground">{hint}</p>
          {shown && (
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}