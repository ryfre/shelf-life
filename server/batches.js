import { daysBetween, toDateString } from './dates.js'
import { markedDownPrice, suggestAction } from './rules.js'

export const BATCH_SELECT = `
  SELECT b.id, b.product_id, b.quantity, b.packed_on, b.sell_by, b.markdown_pct,
         p.name AS product_name, p.category, p.item_number, p.unit_price_cents
  FROM batches b
  JOIN products p ON p.id = b.product_id`

/** Shape a database row for the API, adding the date math and suggested action. */
export function toBatch(row, today) {
  const sellBy = toDateString(row.sell_by)
  const daysLeft = daysBetween(today, sellBy)
  const unitPrice = Number(row.unit_price_cents)
  const markdownPct = Number(row.markdown_pct)
  const price = markedDownPrice(unitPrice, markdownPct)
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    category: row.category,
    itemNumber: row.item_number,
    quantity: Number(row.quantity),
    packedOn: toDateString(row.packed_on),
    sellBy,
    daysLeft,
    markdownPct,
    unitPriceCents: unitPrice,
    priceCents: price,
    valueCents: price * Number(row.quantity),
    suggestion: suggestAction(daysLeft, markdownPct),
  }
}
