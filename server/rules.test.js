// @vitest-environment node
import { addDays, daysBetween, isValidDate, todayIn } from './dates.js'
import { markedDownPrice, suggestAction } from './rules.js'

describe('suggestAction', () => {
  it('pulls anything past its sell-by date', () => {
    expect(suggestAction(-1).action).toBe('pull')
    expect(suggestAction(-5, 50).action).toBe('pull')
  })
  it('marks down 50% on the sell-by date, unless already done', () => {
    expect(suggestAction(0)).toMatchObject({ action: 'markdown', pct: 50 })
    expect(suggestAction(0, 30)).toMatchObject({ action: 'markdown', pct: 50 })
    expect(suggestAction(0, 50).action).toBe('ok')
  })
  it('marks down 30% the day before', () => {
    expect(suggestAction(1)).toMatchObject({ action: 'markdown', pct: 30 })
    expect(suggestAction(1, 30).action).toBe('ok')
  })
  it('leaves fresh product alone', () => {
    expect(suggestAction(4)).toMatchObject({ action: 'ok', label: 'Fresh' })
  })
})

describe('markedDownPrice', () => {
  it('rounds to the nearest cent', () => {
    expect(markedDownPrice(1449, 30)).toBe(1014)
    expect(markedDownPrice(999, 0)).toBe(999)
  })
})

describe('dates', () => {
  it('does calendar math across month and year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-12-03', '2026-12-01')).toBe(-2)
  })
  it('validates real calendar dates only', () => {
    expect(isValidDate('2026-02-28')).toBe(true)
    expect(isValidDate('2026-02-30')).toBe(false)
    expect(isValidDate('12/03/2026')).toBe(false)
  })
  it('uses the store time zone for "today"', () => {
    // 3 a.m. UTC on Dec 4 is still Dec 3 in Chicago.
    expect(todayIn('America/Chicago', new Date('2026-12-04T03:00:00Z'))).toBe('2026-12-03')
  })
})
