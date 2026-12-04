import { useState } from 'react'
import { useAddBatchMutation, useGetProductsQuery } from '../app/api'
import { Field, Modal } from './ui'
import { useRunAction } from '../lib/useRunAction'

function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Put a new batch of product out on the floor. */
export default function ReceiveModal({ today, onClose }) {
  const run = useRunAction()
  const { data: products = [] } = useGetProductsQuery()
  const [addBatch, { isLoading }] = useAddBatchMutation()
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('12')
  const [packedOn, setPackedOn] = useState(today)
  const [sellBy, setSellBy] = useState('')
  const [errors, setErrors] = useState({})

  const product = products.find((p) => String(p.id) === productId)
  const suggestedSellBy = product && packedOn ? addDays(packedOn, product.shelfLifeDays) : ''

  async function submit(e) {
    e.preventDefault()
    const outcome = await run(
      addBatch({ productId: Number(productId), quantity: Number(quantity), packedOn, sellBy: sellBy || undefined }),
      `Received ${quantity} × ${product?.name ?? 'product'}`,
    )
    if (outcome.ok) onClose()
    else setErrors(outcome.fields)
  }

  return (
    <Modal title="Receive product" onClose={onClose}>
      <form onSubmit={submit} className="form" noValidate>
        <Field label="Product" error={errors.productId}>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} required>
            <option value="">Choose a product…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.itemNumber})
              </option>
            ))}
          </select>
        </Field>
        <div className="form__row">
          <Field label="Packages" error={errors.quantity}>
            <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          </Field>
          <Field label="Packed on" error={errors.packedOn}>
            <input type="date" value={packedOn} onChange={(e) => setPackedOn(e.target.value)} required />
          </Field>
        </div>
        <Field
          label="Sell-by date"
          error={errors.sellBy}
          hint={product ? `Leave blank to use ${product.shelfLifeDays}-day shelf life (${suggestedSellBy})` : 'Defaults from the product’s shelf life'}
        >
          <input type="date" value={sellBy} min={packedOn} onChange={(e) => setSellBy(e.target.value)} />
        </Field>
        <div className="form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={isLoading || !productId}>
            {isLoading ? 'Saving…' : 'Add to floor'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
