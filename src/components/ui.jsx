import { useEffect, useRef } from 'react'
import { describeError } from '../app/api'
import { daysLeftLabel, urgency } from '../lib/format'

export function QueryState({ isLoading, error, onRetry, children }) {
  if (isLoading) return <div className="state" aria-busy="true">Loading…</div>
  if (error) {
    return (
      <div className="state state--error" role="alert">
        <p>{describeError(error).message}</p>
        {onRetry && (
          <button type="button" className="btn" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    )
  }
  return children
}

export function DaysBadge({ days }) {
  return <span className={`badge badge--${urgency(days)}`}>{daysLeftLabel(days)}</span>
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const previous = document.activeElement
    ref.current?.querySelector('input, select, button')?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal__head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, error, children, hint }) {
  return (
    <label className={`field${error ? ' has-error' : ''}`}>
      <span className="field__label">{label}</span>
      {children}
      {error ? <span className="field__error">{error}</span> : hint && <span className="field__hint">{hint}</span>}
    </label>
  )
}

/** Horizontal bars for a breakdown, sized relative to the largest value. */
export function BarList({ rows, format }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <p className="muted">Nothing recorded in this period.</p>
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="bars__label">
            <span>{r.label}</span>
            <strong>{format(r.value)}</strong>
          </div>
          <div className="bars__track">
            <div className="bars__fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
