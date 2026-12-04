import { addDays, daysBetween } from './dates.js'
import { withTransaction } from './db.js'

// A realistic fresh-meat department. Prices are per package, in cents.
export const SEED_PRODUCTS = [
  ['Ribeye Steak, Choice', 'Beef', 'BF-1001', 5, 2499],
  ['Ground Beef 80/20, 3 lb', 'Beef', 'BF-1002', 2, 1449],
  ['Beef Stew Meat', 'Beef', 'BF-1003', 4, 1099],
  ['Boneless Pork Chops', 'Pork', 'PK-2001', 5, 1299],
  ['Pork Spare Ribs', 'Pork', 'PK-2002', 6, 1899],
  ['Italian Sausage', 'Pork', 'PK-2003', 7, 899],
  ['Boneless Chicken Breast, 4 lb', 'Poultry', 'PL-3001', 3, 1599],
  ['Chicken Thighs, Bone-In', 'Poultry', 'PL-3002', 3, 999],
  ['Whole Rotisserie Chicken', 'Prepared', 'PR-7001', 1, 499],
  ['Atlantic Salmon Fillet', 'Seafood', 'SF-4001', 2, 2299],
  ['Raw Shrimp, 2 lb', 'Seafood', 'SF-4002', 3, 1799],
  ['Lamb Loin Chops', 'Lamb', 'LM-5001', 5, 2199],
  ['Sliced Turkey Breast', 'Deli', 'DL-6001', 7, 799],
  ['Smoked Ham, Spiral', 'Deli', 'DL-6002', 10, 3499],
]

// Small seeded random generator so the demo data is the same every reset.
function mulberry32(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Wipe all data and load a fresh demo dataset with dates relative to `today`. */
export async function seedDatabase(db, today) {
  const rand = mulberry32(42)
  const pick = (arr) => arr[Math.floor(rand() * arr.length)]
  const between = (min, max) => min + Math.floor(rand() * (max - min + 1))

  await withTransaction(db, async (client) => {
    await client.query('DELETE FROM shrink_entries')
    await client.query('DELETE FROM batches')
    await client.query('DELETE FROM products')

    const products = []
    for (const [name, category, itemNumber, shelfLife, price] of SEED_PRODUCTS) {
      const { rows } = await client.query(
        `INSERT INTO products (name, category, item_number, shelf_life_days, unit_price_cents)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, shelf_life_days, unit_price_cents`,
        [name, category, itemNumber, shelfLife, price],
      )
      products.push(rows[0])
    }

    // Product on the floor now: one to three batches each, sell-by from yesterday to next week.
    for (const p of products) {
      const count = between(1, 3)
      for (let i = 0; i < count; i++) {
        // About one batch in eight was missed on yesterday’s date check.
        const offset = rand() < 0.12 ? -1 : between(0, Math.min(p.shelf_life_days, 6))
        const sellBy = addDays(today, offset)
        const packedOn = addDays(sellBy, -p.shelf_life_days)
        const daysLeft = daysBetween(today, sellBy)
        // Some of today's and tomorrow's product has already been worked.
        const markdown = daysLeft === 0 && rand() < 0.4 ? 50 : daysLeft === 1 && rand() < 0.3 ? 30 : 0
        await client.query(
          `INSERT INTO batches (product_id, quantity, packed_on, sell_by, markdown_pct)
           VALUES ($1, $2, $3, $4, $5)`,
          [p.id, between(4, 24), packedOn, sellBy, markdown],
        )
      }
    }

    // Thirty days of shrink history.
    const reasons = ['expired', 'expired', 'expired', 'damaged', 'quality', 'other']
    for (let day = 1; day <= 30; day++) {
      const entries = between(0, 4)
      for (let i = 0; i < entries; i++) {
        const p = pick(products)
        const qty = between(1, 6)
        await client.query(
          `INSERT INTO shrink_entries (product_id, quantity, value_cents, reason, recorded_on)
           VALUES ($1, $2, $3, $4, $5)`,
          [p.id, qty, qty * p.unit_price_cents, pick(reasons), addDays(today, -day)],
        )
      }
    }
  })
}
