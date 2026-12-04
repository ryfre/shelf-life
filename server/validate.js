import { isValidDate } from './dates.js'

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

export const CATEGORIES = ['Beef', 'Pork', 'Poultry', 'Seafood', 'Lamb', 'Deli', 'Prepared']
export const SHRINK_REASONS = ['expired', 'damaged', 'quality', 'other']

/**
 * Tiny schema validator: each rule returns an error message or undefined.
 * Throws a 400 HttpError listing every problem at once, so the form can show them all.
 */
export function validate(body, rules) {
  const input = body ?? {}
  const errors = {}
  const value = {}
  for (const [field, check] of Object.entries(rules)) {
    const result = check(input[field], input)
    if (result?.error) errors[field] = result.error
    else if (result && 'value' in result && result.value !== undefined) value[field] = result.value
  }
  if (Object.keys(errors).length) throw new HttpError(400, 'Please fix the highlighted fields.', errors)
  return value
}

export const rules = {
  text: ({ max = 120, optional = false } = {}) => (v) => {
    if (v === undefined || v === null || v === '') {
      return optional ? { value: undefined } : { error: 'Required' }
    }
    if (typeof v !== 'string') return { error: 'Must be text' }
    const trimmed = v.trim()
    if (!trimmed) return { error: 'Required' }
    if (trimmed.length > max) return { error: `Must be ${max} characters or fewer` }
    return { value: trimmed }
  },
  int: ({ min = 0, max = 1_000_000, optional = false } = {}) => (v) => {
    if (v === undefined || v === null || v === '') {
      return optional ? { value: undefined } : { error: 'Required' }
    }
    const n = typeof v === 'string' ? Number(v) : v
    if (!Number.isInteger(n)) return { error: 'Must be a whole number' }
    if (n < min) return { error: `Must be at least ${min}` }
    if (n > max) return { error: `Must be at most ${max}` }
    return { value: n }
  },
  oneOf: (options, { optional = false } = {}) => (v) => {
    if (v === undefined || v === null || v === '') {
      return optional ? { value: undefined } : { error: 'Required' }
    }
    return options.includes(v) ? { value: v } : { error: `Must be one of: ${options.join(', ')}` }
  },
  date: ({ optional = false } = {}) => (v) => {
    if (v === undefined || v === null || v === '') {
      return optional ? { value: undefined } : { error: 'Required' }
    }
    return isValidDate(v) ? { value: v } : { error: 'Must be a date (YYYY-MM-DD)' }
  },
}

export function parseId(raw) {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Not found')
  return id
}
