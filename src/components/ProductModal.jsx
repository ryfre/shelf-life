import { useState } from 'react'
import { useGetMetaQuery, useSaveProductMutation } from '../app/api'
import { parseMoney } from '../lib/format'
import { Field, Modal } from './ui'
import { useRunAction } from '../lib/useRunAction'

export default function ProductModal({ product, onClose }) {
  const run = useRunAction()
  const { data: meta } = useGetMetaQuery()
  const [save, { isLoading }] = useSaveProductMutation()
  const [form, setForm] = useState({
    name: product?.name ?? '',
    category: product?.category ?? 'Beef',
    itemNumber: product?.itemNumber ?? '',
    shelfLifeDays: String(product?.shelfLifeDays ?? 3),
    price: product ? (product.unitPriceCents / 100).toFixed(2) : '',
  })
  const [errors, setErrors] = useState({})
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    const unitPriceCents = parseMoney(form.price)
    if (Number.isNaN(unitPriceCents) || form.price === '') {
      setErrors({ unitPriceCents: 'Enter a price like 12.99' })
      return
    }
    const outcome = await run(
      save({
        id: product?.id,
        name: form.name,
        category: form.category,
        itemNumber: form.itemNumber,
        shelfLifeDays: Number(form.shelfLifeDays),
        unitPriceCents,
      }),
      product ? `Saved ${form.name}` : `Added ${form.name}`,
    )
    if (outcome.ok) onClose()
    else setErrors(outcome.fields)
  }

  return (
    <Modal title={product ? 'Edit product' : 'New product'} onClose={onClose}>
      <form onSubmit={submit} className="form" noValidate>
        <Field label="Name" error={errors.name}>
          <input value={form.name} onChange={set('name')} maxLength={80} required />
        </Field>
        <div className="form__row">
          <Field label="Category" error={errors.category}>
            <select value={form.category} onChange={set('category')}>
              {(meta?.categories ?? [form.category]).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Item number" error={errors.itemNumber}>
            <input value={form.itemNumber} onChange={set('itemNumber')} maxLength={20} placeholder="BF-1004" required />
          </Field>
        </div>
        <div className="form__row">
          <Field label="Shelf life (days)" error={errors.shelfLifeDays}>
            <input type="number" min="1" max="60" value={form.shelfLifeDays} onChange={set('shelfLifeDays')} required />
          </Field>
          <Field label="Price per package ($)" error={errors.unitPriceCents}>
            <input inputMode="decimal" value={form.price} onChange={set('price')} placeholder="12.99" required />
          </Field>
        </div>
        <div className="form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={isLoading}>
            {isLoading ? 'Saving…' : 'Save product'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
