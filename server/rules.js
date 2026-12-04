// Business rules for perishables, modeled on how a fresh department works a
// "date check": anything past its sell-by gets pulled, anything expiring today
// gets a deep markdown, and anything expiring tomorrow gets a lighter one.

export const MARKDOWN_TODAY = 50
export const MARKDOWN_TOMORROW = 30

/**
 * What should happen to a batch with `daysLeft` days until its sell-by date,
 * given the markdown it already has?
 * Returns { action: 'pull' | 'markdown' | 'ok', pct?, label }.
 */
export function suggestAction(daysLeft, currentMarkdown = 0) {
  if (daysLeft < 0) return { action: 'pull', label: 'Past sell-by: pull' }
  if (daysLeft === 0) {
    return currentMarkdown >= MARKDOWN_TODAY
      ? { action: 'ok', label: `Marked down ${currentMarkdown}%` }
      : { action: 'markdown', pct: MARKDOWN_TODAY, label: `Sell-by today: mark down ${MARKDOWN_TODAY}%` }
  }
  if (daysLeft === 1) {
    return currentMarkdown >= MARKDOWN_TOMORROW
      ? { action: 'ok', label: `Marked down ${currentMarkdown}%` }
      : { action: 'markdown', pct: MARKDOWN_TOMORROW, label: `Sell-by tomorrow: mark down ${MARKDOWN_TOMORROW}%` }
  }
  return { action: 'ok', label: currentMarkdown ? `Marked down ${currentMarkdown}%` : 'Fresh' }
}

/** Price after markdown, in cents, rounded to the nearest cent. */
export function markedDownPrice(unitPriceCents, markdownPct) {
  return Math.round(unitPriceCents * (1 - markdownPct / 100))
}
