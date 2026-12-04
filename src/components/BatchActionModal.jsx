import { useState } from 'react'
import { useMarkdownBatchMutation, usePullBatchMutation, useSellBatchMutation } from '../app/api'
import { formatMoney } from '../lib/format'
import { Field, Modal } from './ui'
import { useRunAction } from '../lib/useRunAction'

const TITLES = { sell: 'Record a sale', markdown: 'Mark down', pull: 'Pull to shrink' }
const REASONS = [
  ['expired', 'Past sell-by date'],
  ['damaged', 'Damaged package'],
  ['quality', 'Quality issue (color, odor)'],
  ['other', 'Other'],
]

/** One dialog for the three things you can do to product on the floor. */
export default function BatchActionModal({ batch, mode, onClose }) {
  const run = useRunAction()
  const [sell, sellState] = useSellBatchMutation()
  const [markdown, markdownState] = useMarkdownBatchMutation()
  const [pull, pullState] = usePullBatchMutation()
  const busy = sellState.isLoading || markdownState.isLoading || pullState.isLoading

  const [quantity, setQuantity] = useState(String(mode === 'sell' ? 1 : batch.quantity))
  const [pct, setPct] = useState(String(batch.suggestion.pct || (batch.markdownPct ? batch.markdownPct : 30)))
  const [reason, setReason] = useState(batch.daysLeft < 0 ? 'expired' : 'damaged')
  const [errors, setErrors] = useState({})

  async function submit(e) {
    e.preventDefault()
    let outcome
    if (mode === 'sell') {
      outcome = await run(sell({ id: batch.id, quantity: Number(quantity) }), `Sold ${quantity} × ${batch.productName}`)
    } else if (mode === 'markdown') {
      outcome = await run(markdown({ id: batch.id, pct: Number(pct) }), `${batch.productName} marked down ${pct}%`)
    } else {
      outcome = await run(
        pull({ id: batch.id, quantity: Number(quantity), reason }),
        `Pulled ${quantity} × ${batch.productName} to shrink`,
      )
    }
    if (outcome.ok) onClose()
    else setErrors(outcome.fields)
  }

  const newPrice = Math.round(batch.unitPriceCents * (1 - Number(pct || 0) / 100))

  return (
    <Modal title={`${TITLES[mode]}: ${batch.productName}`} onClose={onClose}>
      <form onSubmit={submit} className="form" noValidate>
        <p className="muted">
          {batch.quantity} on hand · sell-by {batch.sellBy} · regular {formatMoney(batch.unitPriceCents)}
        </p>

        {mode !== 'markdown' && (
          <Field label="Quantity" error={errors.quantity}>
            <input
              type="number"
              min="1"
              max={batch.quantity}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </Field>
        )}

        {mode === 'markdown' && (
          <Field label="Markdown" error={errors.pct} hint={`New price: ${formatMoney(newPrice)}`}>
            <select value={pct} onChange={(e) => setPct(e.target.value)}>
              {[0, 20, 30, 40, 50, 60, 75].map((p) => (
                <option key={p} value={p}>
                  {p === 0 ? 'Remove markdown' : `${p}% off`}
                </option>
              ))}
            </select>
          </Field>
        )}

        {mode === 'pull' && (
          <Field label="Reason" error={errors.reason}>
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        )}

        {mode === 'pull' && (
          <p className="callout">
            This removes the product from inventory and logs{' '}
            <strong>{formatMoney(batch.unitPriceCents * (Number(quantity) || 0))}</strong> of shrink.
          </p>
        )}

        <div className="form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={`btn ${mode === 'pull' ? 'btn--danger' : 'btn--primary'}`} disabled={busy}>
            {busy ? 'Saving…' : TITLES[mode]}
          </button>
        </div>
      </form>
    </Modal>
  )
}
