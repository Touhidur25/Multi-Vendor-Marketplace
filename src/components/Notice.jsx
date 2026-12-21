import { CircleCheck, Clock, Info, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'

const TONES = {
  success: { box: 'border-success/40 bg-success/10', icon: CircleCheck, iconClass: 'text-success-foreground' },
  warning: { box: 'border-warning/50 bg-warning/15', icon: Clock, iconClass: 'text-warning-foreground' },
  danger: { box: 'border-destructive/40 bg-destructive/5', icon: ShieldAlert, iconClass: 'text-danger-foreground' },
  info: { box: 'border-primary/30 bg-secondary', icon: Info, iconClass: 'text-primary' },
}

export default function Notice({ tone = 'info', title, children, className }) {
  const { box, icon: Icon, iconClass } = TONES[tone]

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-md border p-4 text-sm', box, className)}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', iconClass)} aria-hidden="true" />
      <div>
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="mt-1 text-muted-foreground">{children}</div>}
      </div>
    </div>
  )
}