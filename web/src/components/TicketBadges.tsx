import { Badge } from '@/components/ui/badge'
import {
  TICKET_STATUS_LABELS,
  TRIAGE_MODE_LABELS,
  type TicketStatus,
  type TriageMode,
} from '@/domain/ticket'
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from '@/domain/triage'

const PRIORITY_STYLE: Record<PriorityLevel, string> = {
  P1: 'border-red-300 bg-red-100 text-red-900',
  P2: 'border-orange-300 bg-orange-100 text-orange-900',
  P3: 'border-amber-300 bg-amber-100 text-amber-900',
  P4: 'border-emerald-300 bg-emerald-100 text-emerald-900',
}

const STATUS_STYLE: Record<TicketStatus, string> = {
  open: 'border-blue-300 bg-blue-100 text-blue-900',
  in_progress: 'border-violet-300 bg-violet-100 text-violet-900',
  resolved: 'border-emerald-300 bg-emerald-100 text-emerald-900',
  cancelled: 'border-slate-300 bg-slate-100 text-slate-700',
}

const LEVEL_STYLE: Record<ImpactLevel | UrgencyLevel, string> = {
  Tinggi: 'border-red-200 bg-red-50 text-red-800',
  Sedang: 'border-amber-200 bg-amber-50 text-amber-800',
  Rendah: 'border-slate-200 bg-slate-50 text-slate-700',
}

export function PriorityBadge({ priority }: { priority: PriorityLevel }) {
  return (
    <Badge variant="outline" className={PRIORITY_STYLE[priority]}>
      {PRIORITY_LABELS[priority]}
    </Badge>
  )
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <Badge variant="outline" className={STATUS_STYLE[status]}>
      {TICKET_STATUS_LABELS[status]}
    </Badge>
  )
}

export function CategoryBadge({
  category,
}: {
  category: TicketCategory | null
}) {
  if (!category) {
    return (
      <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900">
        Belum ditetapkan
      </Badge>
    )
  }
  return <Badge variant="secondary">{CATEGORY_LABELS[category]}</Badge>
}

export function LevelBadge({
  level,
  prefix,
}: {
  level: ImpactLevel | UrgencyLevel | null
  prefix?: string
}) {
  if (!level) {
    return (
      <Badge variant="outline" className="border-slate-200 text-slate-500">
        {prefix ? `${prefix}: -` : '-'}
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className={LEVEL_STYLE[level]}>
      {prefix ? `${prefix}: ${level}` : level}
    </Badge>
  )
}

export function TriageModeBadge({ mode }: { mode: TriageMode }) {
  if (mode === 'manual_fallback') {
    return (
      <Badge variant="outline" className="border-red-300 bg-red-50 text-red-800">
        Perlu Triase Manual
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-800">
      {TRIAGE_MODE_LABELS[mode]}
    </Badge>
  )
}
