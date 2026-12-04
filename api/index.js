// Vercel serverless entry point: every /api/* request is rewritten here
// (see vercel.json) and handled by the Express app.
import { createApp } from '../server/app.js'
import { getPool } from '../server/db.js'

const app = createApp({
  db: getPool(),
  allowDemoReset: process.env.ALLOW_DEMO_RESET !== 'false',
})

export default app
