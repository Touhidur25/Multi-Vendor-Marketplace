import { cn } from '@/lib/utils'
import { TONE_CLASSES } from '@/lib/tones'

export default function StatusBadge({ tone = 'neutral', className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded px-2 py-0.5 text-xs font-medium',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}