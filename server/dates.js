// Calendar-date helpers. Dates are plain 'YYYY-MM-DD' strings so there are
// no timezone surprises: a sell-by date is a day, not an instant.

export const STORE_TIME_ZONE = process.env.STORE_TIME_ZONE || 'America/Chicago'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Today's date in the store's time zone. */
export function todayIn(timeZone = STORE_TIME_ZONE, now = new Date()) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from, to) {
  const ms = new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

/** Postgres drivers may return DATE columns as Date objects or strings; normalize to a string. */
export function toDateString(value) {
  if (value instanceof Date) {
    // Drivers build DATE values at either UTC midnight or local midnight.
    if (value.getUTCHours() === 0 && value.getUTCMinutes() === 0) return value.toISOString().slice(0, 10)
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return String(value).slice(0, 10)
}
