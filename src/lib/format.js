const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const formatMoney = (cents) => money.format((cents || 0) / 100)

/** '2026-12-03' -> 'Thu, Dec 3' (read as a calendar date, not shifted by time zone) */
export function formatDate(date) {
  if (!date) return ''
  const d = new Date(`${date}T12:00:00Z`)
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function daysLeftLabel(days) {
  if (days < -1) return `${-days} days past`
  if (days === -1) return 'Yesterday'
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return `${days} days`
}

export function urgency(days) {
  if (days < 0) return 'expired'
  if (days <= 1) return 'urgent'
  if (days <= 2) return 'soon'
  return 'fresh'
}

/** Percent change, or null when there's nothing to compare against. */
export function percentChange(current, previous) {
  if (!previous) return null
  return Math.round(((current - previous) / previous) * 100)
}

/** '$12.34' / '12.34' -> 1234 cents, or NaN */
export function parseMoney(text) {
  const n = Number(String(text).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) : NaN
}
