// Classes for each colour tone (soft background + readable text)
export const TONE_CLASSES = {
  success: 'bg-success/15 text-success-foreground',
  warning: 'bg-warning/20 text-warning-foreground',
  danger: 'bg-destructive/10 text-danger-foreground',
  info: 'bg-secondary text-primary',
  accent: 'bg-marigold/15 text-marigold-foreground',
  neutral: 'bg-muted text-foreground',
  dark: 'bg-primary text-primary-foreground',
}

// One place decides which colour each status gets
export const STATUS_TONE = {
  draft: 'neutral',
  submitted: 'warning',
  under_review: 'warning',
  pending_review: 'warning',
  approved: 'success',
  published: 'success',
  rejected: 'danger',
  active: 'success',
  suspended: 'danger',
  closed: 'neutral',
  archived: 'neutral',
  deletion_requested: 'warning',
}

export const STATUS_LABEL = {
  draft: 'Draft',
  submitted: 'Pending',
  under_review: 'Under review',
  pending_review: 'In review',
  approved: 'Approved',
  published: 'Published',
  rejected: 'Rejected',
  active: 'Active',
  suspended: 'Suspended',
  closed: 'Closed',
  archived: 'Archived',
  deletion_requested: 'Deletion requested',
}

export const ROLE_TONE = {
  buyer: 'info',
  seller: 'accent',
  admin: 'dark',
  support: 'neutral',
  finance: 'neutral',
}