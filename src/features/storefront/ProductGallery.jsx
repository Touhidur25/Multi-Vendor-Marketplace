import { useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export default function ProductGallery({ images, title }) {
  const [index, setIndex] = useState(0)

  if (images.length === 0) {
    return (
      <div className="grid aspect-square place-items-center rounded-lg border bg-muted">
        <ImageIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">No image available</span>
      </div>
    )
  }

  const current = images[Math.min(index, images.length - 1)]

  return (
    <div className="space-y-3">
      <div className="aspect-square overflow-hidden rounded-lg border bg-muted">
        <img
          src={current.url}
          alt={current.alt_text || title}
          className="size-full object-contain"
        />
      </div>

      {images.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {images.map((img, i) => (
            <li key={img.id}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show image ${i + 1} of ${images.length}`}
                aria-current={i === index}
                className={cn(
                  'size-16 overflow-hidden rounded-md border-2 bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  i === index ? 'border-primary' : 'border-transparent hover:border-border',
                )}
              >
                <img src={img.url} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}