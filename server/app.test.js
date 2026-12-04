// @vitest-environment node
import request from 'supertest'
import { createApp } from './app.js'
import { createMemoryDb } from './db.js'
import { seedDatabase, SEED_PRODUCTS } from './seed.js'

const TODAY = '2026-12-03'

async function setup({ seed = true } = {}) {
  const db = await createMemoryDb()
  if (seed) await seedDatabase(db, TODAY)
  const app = createApp({ db, today: () => TODAY })
  return { db, api: request(app) }
}

async function addProduct(api, overrides = {}) {
  const res = await api.post('/api/products').send({
    name: 'Test Brisket',
    category: 'Beef',
    itemNumber: 'bf-9999',
    shelfLifeDays: 4,
    unitPriceCents: 3000,
    ...overrides,
  })
  return res
}

describe('products', () => {
  it('lists seeded products with on-hand counts', async () => {
    const { api } = await setup()
    const res = await api.get('/api/products').expect(200)
    expect(res.body).toHaveLength(SEED_PRODUCTS.length)
    expect(res.body[0]).toMatchObject({ name: expect.any(String), onHand: expect.any(Number) })
  })

  it('creates a product and uppercases the item number', async () => {
    const { api } = await setup({ seed: false })
    const res = await addProduct(api)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: 'Test Brisket', itemNumber: 'BF-9999', onHand: 0 })
  })

  it('reports every invalid field at once', async () => {
    const { api } = await setup({ seed: false })
    const res = await api.post('/api/products').send({ name: '', category: 'Candy', shelfLifeDays: 0 })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.details).sort()).toEqual(
      ['category', 'itemNumber', 'name', 'shelfLifeDays', 'unitPriceCents'].sort(),
    )
  })

  it('rejects a duplicate item number with 409', async () => {
    const { api } = await setup({ seed: false })
    await addProduct(api)
    const res = await addProduct(api, { name: 'Other' })
    expect(res.status).toBe(409)
    expect(res.body.details.itemNumber).toBeDefined()
  })

  it('updates and deletes a product', async () => {
    const { api } = await setup({ seed: false })
    const { body: p } = await addProduct(api)
    const updated = await api.put(`/api/products/${p.id}`).send({ ...p, name: 'Brisket Flat', unitPriceCents: 3200 })
    expect(updated.body).toMatchObject({ name: 'Brisket Flat', unitPriceCents: 3200 })
    await api.delete(`/api/products/${p.id}`).expect(204)
    await api.delete(`/api/products/${p.id}`).expect(404)
  })
})

describe('batches', () => {
  it('defaults the sell-by date from the product shelf life', async () => {
    const { api } = await setup({ seed: false })
    const { body: p } = await addProduct(api, { shelfLifeDays: 4 })
    const res = await api.post('/api/batches').send({ productId: p.id, quantity: 10 })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ packedOn: TODAY, sellBy: '2026-12-07', daysLeft: 4, quantity: 10 })
    expect(res.body.suggestion.action).toBe('ok')
  })

  it('refuses a sell-by date before the pack date', async () => {
    const { api } = await setup({ seed: false })
    const { body: p } = await addProduct(api)
    const res = await api.post('/api/batches').send({ productId: p.id, quantity: 1, packedOn: TODAY, sellBy: '2026-12-01' })
    expect(res.status).toBe(400)
    expect(res.body.details.sellBy).toBeDefined()
  })

  it('suggests markdowns and pulls based on the date', async () => {
    const { api } = await setup({ seed: false })
    const { body: p } = await addProduct(api, { shelfLifeDays: 3 })
    const make = (sellBy) => api.post('/api/batches').send({ productId: p.id, quantity: 5, packedOn: '2026-11-28', sellBy })
    expect((await make('2026-12-02')).body.suggestion).toMatchObject({ action: 'pull' })
    expect((await make('2026-12-03')).body.suggestion).toMatchObject({ action: 'markdown', pct: 50 })
    expect((await make('2026-12-04')).body.suggestion).toMatchObject({ action: 'markdown', pct: 30 })
  })

  it('filters by date window and category', async () => {
    const { api } = await setup()
    const all = (await api.get('/api/batches')).body
    const expired = (await api.get('/api/batches?window=expired')).body
    const todayOnly = (await api.get('/api/batches?window=today')).body
    const poultry = (await api.get('/api/batches?category=Poultry')).body
    expect(expired.every((b) => b.daysLeft < 0)).toBe(true)
    expect(todayOnly.every((b) => b.daysLeft === 0)).toBe(true)
    expect(poultry.every((b) => b.category === 'Poultry')).toBe(true)
    expect(all.length).toBeGreaterThan(expired.length)
    await api.get('/api/batches?window=nope').expect(400)
  })

  it('marks down, sells, and refuses to oversell', async () => {
    const { api } = await setup({ seed: false })
    const { body: p } = await addProduct(api, { unitPriceCents: 1000 })
    const { body: b } = await api.post('/api/batches').send({ productId: p.id, quantity: 5 })

    const marked = await api.post(`/api/batches/${b.id}/markdown`).send({ pct: 30 })
    expect(marked.body).toMatchObject({ markdownPct: 30, priceCents: 700, valueCents: 3500 })

    const sold = await api.post(`/api/batches/${b.id}/sell`).send({ quantity: 2 })
    expect(sold.body.quantity).toBe(3)

    const over = await api.post(`/api/batches/${b.id}/sell`).send({ quantity: 4 })
    expect(over.status).toBe(400)
    expect(over.body.details.quantity).toMatch(/Only 3/)
  })

  it('pulls product into the shrink log at full price', async () => {
    const { api } = await setup({ seed: false })
    const { body: p } = await addProduct(api, { unitPriceCents: 1000 })
    const { body: b } = await api.post('/api/batches').send({ productId: p.id, quantity: 4 })
    await api.post(`/api/batches/${b.id}/markdown`).send({ pct: 50 })

    const pulled = await api.post(`/api/batches/${b.id}/pull`).send({ reason: 'expired' })
    expect(pulled.body.quantity).toBe(0)

    const shrink = (await api.get('/api/shrink?days=7')).body
    expect(shrink.totalCents).toBe(4000)
    expect(shrink.recent[0]).toMatchObject({ productName: 'Test Brisket', quantity: 4, reason: 'expired', recordedOn: TODAY })

    // Emptied batches drop off the floor list.
    expect((await api.get('/api/batches')).body).toHaveLength(0)
  })

  it('rejects an unknown shrink reason', async () => {
    const { api } = await setup({ seed: false })
    const { body: p } = await addProduct(api)
    const { body: b } = await api.post('/api/batches').send({ productId: p.id, quantity: 1 })
    const res = await api.post(`/api/batches/${b.id}/pull`).send({ reason: 'ate-it' })
    expect(res.status).toBe(400)
  })

  it('returns 404 for a missing batch', async () => {
    const { api } = await setup({ seed: false })
    await api.post('/api/batches/9999/sell').send({ quantity: 1 }).expect(404)
    await api.post('/api/batches/abc/sell').send({ quantity: 1 }).expect(404)
  })
})

describe('reports', () => {
  it('summarizes the department on the dashboard', async () => {
    const { api } = await setup()
    const d = (await api.get('/api/dashboard')).body
    expect(d.today).toBe(TODAY)
    expect(d.counts.batches).toBeGreaterThan(0)
    expect(d.actions.every((a) => a.suggestion.action !== 'ok')).toBe(true)
    expect(d.shrink.thisWeekCents).toBeGreaterThanOrEqual(0)
    expect(d.atRiskValueCents).toBeLessThanOrEqual(d.inventoryValueCents)
  })

  it('breaks shrink down by category, reason, and product', async () => {
    const { api } = await setup()
    const s = (await api.get('/api/shrink?days=30')).body
    expect(s.days).toBe(30)
    const byCatTotal = s.byCategory.reduce((t, r) => t + r.valueCents, 0)
    const byReasonTotal = s.byReason.reduce((t, r) => t + r.valueCents, 0)
    expect(byCatTotal).toBe(s.totalCents)
    expect(byReasonTotal).toBe(s.totalCents)
    expect(s.topProducts.length).toBeLessThanOrEqual(5)
  })

  it('resets demo data, and can be disabled', async () => {
    const db = await createMemoryDb()
    const api = request(createApp({ db, today: () => TODAY }))
    await api.post('/api/demo/reset').expect(200)
    expect((await api.get('/api/products')).body).toHaveLength(SEED_PRODUCTS.length)

    const locked = request(createApp({ db, today: () => TODAY, allowDemoReset: false }))
    await locked.post('/api/demo/reset').expect(403)
  })

  it('sets up an empty database once and leaves existing data alone', async () => {
    const { ensureDatabase } = await import('./db.js')
    const { newDb } = await import('pg-mem')
    const { Pool } = newDb().adapters.createPg()
    const db = new Pool() // no tables yet
    expect(await ensureDatabase(db, TODAY)).toEqual({ seeded: true })
    expect(await ensureDatabase(db, TODAY)).toEqual({ seeded: false })
    const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM products')
    expect(rows[0].n).toBe(SEED_PRODUCTS.length)
  })

  it('answers unknown API routes and bad JSON with JSON errors', async () => {
    const { api } = await setup({ seed: false })
    const res = await api.get('/api/nope').expect(404)
    expect(res.body.error).toBe('Not found')
    const bad = await api.post('/api/products').set('Content-Type', 'application/json').send('{oops')
    expect(bad.status).toBe(400)
  })
})
