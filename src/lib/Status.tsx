/** How a TIP's status and number read on the page. */

/**
 * Green for what's live on Mainnet, blue for what's approved, a grey dot for
 * open work and a ring for closed or parked work.
 */
export type Tone = 'live' | 'approved' | 'open' | 'closed'

export type StatusInfo = { key: string; label: string; tone: Tone }

const closed = new Set([
  'backlog',
  'withdrawn',
  'cancelled',
  'canceled',
  'rejected',
  'superseded',
  'stagnant',
  'obsolete',
])

/** A status's filter key, its label in sentence case, and its tone. An open pull request reads as Proposed. */
export function statusOf(status: string, isPr?: boolean): StatusInfo {
  if (isPr) return { key: 'proposed', label: 'Proposed', tone: 'open' }
  const clean = status.trim() || 'Draft'
  const key = clean.toLowerCase().replace(/\s+/g, '-')
  const label = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase()
  const tone: Tone =
    key === 'mainnet'
      ? 'live'
      : key === 'approved'
        ? 'approved'
        : closed.has(key)
          ? 'closed'
          : 'open'
  return { key, label, tone }
}

/** Filter order: what's live, what's next, open work, then what's parked or closed. */
const order = [
  'mainnet',
  'approved',
  'draft',
  'proposed',
  'in-review',
  'review',
  'last-call',
  'backlog',
  'withdrawn',
  'cancelled',
  'canceled',
  'rejected',
]

export function compareStatus(a: string, b: string) {
  const ai = order.indexOf(a)
  const bi = order.indexOf(b)
  if (ai === -1 && bi === -1) return a.localeCompare(b)
  if (ai === -1) return 1
  if (bi === -1) return -1
  return ai - bi
}

export function Status({ status, isPr }: { status: string; isPr?: boolean }) {
  const info = statusOf(status, isPr)
  return (
    <span className="status" data-tone={info.tone}>
      {info.label}
    </span>
  )
}

/** A TIP number; an alternative proposal's suffix (1016-1) sets as a superscript. */
export function TipNumber({ value }: { value: string }) {
  const match = value.match(/^(.+)-(\d+)$/)
  if (!match || !/\d/.test(match[1])) return <span className="tip-number">{value}</span>
  return (
    <span className="tip-number">
      {match[1]}
      <span className="sr-only">-</span>
      <sup>{match[2]}</sup>
    </span>
  )
}

/** Text with each TIP reference (TIP-20, TIP-1016-1) kept on one line. */
export function TipRefs({ text }: { text: string }) {
  return text.split(/(TIP-\d+(?:-\d+)?)/g).map((part, i) =>
    i % 2 ? (
      <span className="tip-ref" key={i}>
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/** An ISO date as month, day and year, such as Mar 21, 2026. */
export function formatDate(iso: string) {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}
