import express from 'express'
import { addDays, todayIn, toDateString } from './dates.js'
import { withTransaction } from './db.js'
import { seedDatabase } from './seed.js'
import { BATCH_SELECT, toBatch } from './batches.js'
import { CATEGORIES, HttpError, parseId, rules, SHRINK_REASONS, validate } from './validate.js'

const productRules = {
  name: rules.text({ max: 80 }),
  category: rules.oneOf(CATEGORIES),
  itemNumber: rules.text({ max: 20 }),
  shelfLifeDays: rules.int({ min: 1, max: 60 }),
  unitPriceCents: rules.int({ min: 0, max: 100_000 }),
}

function toProduct(row, onHand = 0) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    itemNumber: row.item_number,
    shelfLifeDays: Number(row.shelf_life_days),
    unitPriceCents: Number(row.unit_price_cents),
    onHand,
  }
}

/**
 * Build the Express app.
 * @param {object} deps
 * @param {import('pg').Pool} deps.db  Postgres pool (real or pg-mem)
 * @param {() => string} [deps.today]  returns today's date; injectable for tests
 * @param {boolean} [deps.allowDemoReset]
 */
export function createApp({ db, today = () => todayIn(), allowDemoReset = true }) {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '20kb' }))

  const api = express.Router()

  api.get('/health', async (_req, res) => {
    await db.query('SELECT 1')
    res.json({ ok: true, today: today() })
  })

  // ---------- Products ----------

  api.get('/products', async (_req, res) => {
    const [{ rows: products }, { rows: stock }] = await Promise.all([
      db.query('SELECT * FROM products ORDER BY category, name'),
      db.query('SELECT product_id, quantity FROM batches WHERE quantity > 0'),
    ])
    const onHand = new Map()
    for (const s of stock) onHand.set(s.product_id, (onHand.get(s.product_id) || 0) + Number(s.quantity))
    res.json(products.map((p) => toProduct(p, onHand.get(p.id) || 0)))
  })

  api.post('/products', async (req, res) => {
    const p = validate(req.body, productRules)
    const { rows } = await db.query(
      `INSERT INTO products (name, category, item_number, shelf_life_days, unit_price_cents)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [p.name, p.category, p.itemNumber.toUpperCase(), p.shelfLifeDays, p.unitPriceCents],
    )
    res.status(201).json(toProduct(rows[0]))
  })

  api.put('/products/:id', async (req, res) => {
    const id = parseId(req.params.id)
    const p = validate(req.body, productRules)
    const { rows } = await db.query(
      `UPDATE products SET name = $1, category = $2, item_number = $3, shelf_life_days = $4, unit_price_cents = $5
       WHERE id = $6 RETURNING *`,
      [p.name, p.category, p.itemNumber.toUpperCase(), p.shelfLifeDays, p.unitPriceCents, id],
    )
    if (!rows.length) throw new HttpError(404, 'Product not found')
    res.json(toProduct(rows[0]))
  })

  api.delete('/products/:id', async (req, res) => {
    const id = parseId(req.params.id)
    const { rowCount } = await db.query('DELETE FROM products WHERE id = $1', [id])
    if (!rowCount) throw new HttpError(404, 'Product not found')
    res.status(204).end()
  })

  // ---------- Batches (product on the floor) ----------

  api.get('/batches', async (req, res) => {
    const t = today()
    const { window = 'all', category } = req.query
    const where = ['b.quantity > 0']
    const params = []
    if (window === 'expired') {
      params.push(t)
      where.push(`b.sell_by < $${params.length}`)
    } else if (window === 'today') {
      params.push(t)
      where.push(`b.sell_by = $${params.length}`)
    } else if (window === 'soon') {
      params.push(t, addDays(t, 2))
      where.push(`b.sell_by >= $${params.length - 1} AND b.sell_by <= $${params.length}`)
    } else if (window !== 'all') {
      throw new HttpError(400, 'window must be one of: all, expired, today, soon')
    }
    if (category) {
      params.push(category)
      where.push(`p.category = $${params.length}`)
    }
    const { rows } = await db.query(
      `${BATCH_SELECT} WHERE ${where.join(' AND ')} ORDER BY b.sell_by, p.name`,
      params,
    )
    res.json(rows.map((r) => toBatch(r, t)))
  })

  api.post('/batches', async (req, res) => {
    const t = today()
    const input = validate(req.body, {
      productId: rules.int({ min: 1 }),
      quantity: rules.int({ min: 1, max: 999 }),
      packedOn: rules.date({ optional: true }),
      sellBy: rules.date({ optional: true }),
    })
    const { rows: found } = await db.query('SELECT * FROM products WHERE id = $1', [input.productId])
    if (!found.length) throw new HttpError(400, 'Please fix the highlighted fields.', { productId: 'Unknown product' })

    const packedOn = input.packedOn || t
    // Default the sell-by date from the product's shelf life, like a scale label would.
    const sellBy = input.sellBy || addDays(packedOn, Number(found[0].shelf_life_days))
    if (sellBy < packedOn) {
      throw new HttpError(400, 'Please fix the highlighted fields.', { sellBy: 'Sell-by date can’t be before the pack date' })
    }
    const { rows } = await db.query(
      `INSERT INTO batches (product_id, quantity, packed_on, sell_by) VALUES ($1, $2, $3, $4) RETURNING id`,
      [input.productId, input.quantity, packedOn, sellBy],
    )
    const { rows: created } = await db.query(`${BATCH_SELECT} WHERE b.id = $1`, [rows[0].id])
    res.status(201).json(toBatch(created[0], t))
  })

  async function loadBatch(client, id) {
    const { rows } = await client.query(`${BATCH_SELECT} WHERE b.id = $1`, [id])
    if (!rows.length) throw new HttpError(404, 'Batch not found')
    return rows[0]
  }

  api.post('/batches/:id/markdown', async (req, res) => {
    const id = parseId(req.params.id)
    const { pct } = validate(req.body, { pct: rules.int({ min: 0, max: 90 }) })
    await loadBatch(db, id)
    await db.query('UPDATE batches SET markdown_pct = $1 WHERE id = $2', [pct, id])
    res.json(toBatch(await loadBatch(db, id), today()))
  })

  api.post('/batches/:id/sell', async (req, res) => {
    const id = parseId(req.params.id)
    const { quantity } = validate(req.body, { quantity: rules.int({ min: 1, max: 999 }) })
    const batch = await loadBatch(db, id)
    if (quantity > Number(batch.quantity)) {
      throw new HttpError(400, 'Please fix the highlighted fields.', { quantity: `Only ${batch.quantity} on hand` })
    }
    await db.query('UPDATE batches SET quantity = quantity - $1::int WHERE id = $2', [quantity, id])
    res.json(toBatch(await loadBatch(db, id), today()))
  })

  // Pulling product moves it out of inventory and into the shrink log, in one transaction.
  api.post('/batches/:id/pull', async (req, res) => {
    const id = parseId(req.params.id)
    const t = today()
    const input = validate(req.body, {
      quantity: rules.int({ min: 1, max: 999, optional: true }),
      reason: rules.oneOf(SHRINK_REASONS),
    })
    const result = await withTransaction(db, async (client) => {
      const batch = await loadBatch(client, id)
      const onHand = Number(batch.quantity)
      const qty = input.quantity ?? onHand
      if (qty < 1 || qty > onHand) {
        throw new HttpError(400, 'Please fix the highlighted fields.', { quantity: `Only ${onHand} on hand` })
      }
      await client.query('UPDATE batches SET quantity = quantity - $1::int WHERE id = $2', [qty, id])
      // Shrink is valued at the original (cost-basis) price, not the markdown price.
      await client.query(
        `INSERT INTO shrink_entries (product_id, batch_id, quantity, value_cents, reason, recorded_on)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [batch.product_id, id, qty, qty * Number(batch.unit_price_cents), input.reason, t],
      )
      return loadBatch(client, id)
    })
    res.json(toBatch(result, t))
  })

  // ---------- Reports ----------

  api.get('/dashboard', async (_req, res) => {
    const t = today()
    const weekAgo = addDays(t, -6)
    const twoWeeksAgo = addDays(t, -13)
    const [{ rows: batchRows }, { rows: shrinkRows }] = await Promise.all([
      db.query(`${BATCH_SELECT} WHERE b.quantity > 0 ORDER BY b.sell_by, p.name`),
      db.query('SELECT value_cents, recorded_on FROM shrink_entries WHERE recorded_on >= $1', [twoWeeksAgo]),
    ])
    const batches = batchRows.map((r) => toBatch(r, t))
    const sum = (list, f) => list.reduce((total, x) => total + f(x), 0)

    const expired = batches.filter((b) => b.daysLeft < 0)
    const dueToday = batches.filter((b) => b.daysLeft === 0)
    const dueTomorrow = batches.filter((b) => b.daysLeft === 1)
    const thisWeek = shrinkRows.filter((s) => toDateString(s.recorded_on) >= weekAgo)
    const lastWeek = shrinkRows.filter((s) => toDateString(s.recorded_on) < weekAgo)

    res.json({
      today: t,
      counts: {
        batches: batches.length,
        units: sum(batches, (b) => b.quantity),
        expired: expired.length,
        dueToday: dueToday.length,
        dueTomorrow: dueTomorrow.length,
      },
      atRiskValueCents: sum([...expired, ...dueToday, ...dueTomorrow], (b) => b.valueCents),
      inventoryValueCents: sum(batches, (b) => b.valueCents),
      shrink: {
        thisWeekCents: sum(thisWeek, (s) => Number(s.value_cents)),
        lastWeekCents: sum(lastWeek, (s) => Number(s.value_cents)),
      },
      actions: batches.filter((b) => b.suggestion.action !== 'ok'),
    })
  })

  api.get('/shrink', async (req, res) => {
    const t = today()
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30
    const since = addDays(t, -(days - 1))
    const [byCategory, byReason, byProduct, recent] = await Promise.all([
      db.query(
        `SELECT p.category AS label, SUM(s.value_cents) AS value_cents, SUM(s.quantity) AS units
         FROM shrink_entries s JOIN products p ON p.id = s.product_id
         WHERE s.recorded_on >= $1 GROUP BY p.category ORDER BY value_cents DESC`,
        [since],
      ),
      db.query(
        `SELECT s.reason AS label, SUM(s.value_cents) AS value_cents, SUM(s.quantity) AS units
         FROM shrink_entries s WHERE s.recorded_on >= $1 GROUP BY s.reason ORDER BY value_cents DESC`,
        [since],
      ),
      db.query(
        `SELECT p.name AS label, SUM(s.value_cents) AS value_cents, SUM(s.quantity) AS units
         FROM shrink_entries s JOIN products p ON p.id = s.product_id
         WHERE s.recorded_on >= $1 GROUP BY p.name ORDER BY value_cents DESC LIMIT 5`,
        [since],
      ),
      db.query(
        `SELECT s.id, s.quantity, s.value_cents, s.reason, s.recorded_on, p.name AS product_name, p.category
         FROM shrink_entries s JOIN products p ON p.id = s.product_id
         WHERE s.recorded_on >= $1 ORDER BY s.recorded_on DESC, s.id DESC LIMIT 25`,
        [since],
      ),
    ])
    const totals = (rows) =>
      rows.map((r) => ({ label: r.label, valueCents: Number(r.value_cents), units: Number(r.units) }))
    const byCat = totals(byCategory.rows)
    res.json({
      days,
      since,
      totalCents: byCat.reduce((t2, r) => t2 + r.valueCents, 0),
      totalUnits: byCat.reduce((t2, r) => t2 + r.units, 0),
      byCategory: byCat,
      byReason: totals(byReason.rows),
      topProducts: totals(byProduct.rows),
      recent: recent.rows.map((r) => ({
        id: r.id,
        productName: r.product_name,
        category: r.category,
        quantity: Number(r.quantity),
        valueCents: Number(r.value_cents),
        reason: r.reason,
        recordedOn: toDateString(r.recorded_on),
      })),
    })
  })

  api.get('/meta', (_req, res) => {
    res.json({ categories: CATEGORIES, shrinkReasons: SHRINK_REASONS, allowDemoReset })
  })

  api.post('/demo/reset', async (_req, res) => {
    if (!allowDemoReset) throw new HttpError(403, 'Demo reset is disabled')
    await seedDatabase(db, today())
    res.json({ ok: true })
  })

  app.use('/api', api)

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')))

  // Errors: validation and known errors keep their status; Postgres unique violations become 409s.
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON' })
    }
    if (err.code === '23505') {
      return res.status(409).json({ error: 'That item number is already in use.', details: { itemNumber: 'Already in use' } })
    }
    const status = err.status || 500
    if (status >= 500) console.error(err)
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on our end.' : err.message, details: err.details })
  })

  return app
}
