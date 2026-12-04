// Vercel serverless entry point: every /api/* request is rewritten here
// (see vercel.json) and handled by the Express app.
import { createApp } from '../server/app.js'
import { ensureDatabase, getPool } from '../server/db.js'

const db = getPool()
const app = createApp({
  db,
  allowDemoReset: process.env.ALLOW_DEMO_RESET !== 'false',
})

// Make sure the tables exist (and load demo data into an empty database)
// before the first request on each instance. Later requests skip this.
let ready
export default async function handler(req, res) {
  ready ??= ensureDatabase(db).catch((err) => {
    ready = undefined // retry on the next request
    throw err
  })
  try {
    await ready
  } catch (err) {
    console.error('Database setup failed', err)
    res.statusCode = 503
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ error: 'The database is unavailable. Please try again shortly.' }))
  }
  return app(req, res)
}
