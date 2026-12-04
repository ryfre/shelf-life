// Local API server. Uses DATABASE_URL if set (e.g. from `vercel env pull`),
// otherwise an in-memory Postgres loaded with demo data, so the app runs with zero setup.
import { createApp } from './app.js'
import { createMemoryDb, getPool } from './db.js'
import { todayIn } from './dates.js'
import { seedDatabase } from './seed.js'

const PORT = Number(process.env.API_PORT) || 3001

let db
if (process.env.DATABASE_URL) {
  db = getPool()
  console.log('Using the database in DATABASE_URL')
} else {
  db = await createMemoryDb()
  await seedDatabase(db, todayIn())
  console.log('No DATABASE_URL set: using an in-memory database with demo data')
}

createApp({ db }).listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`))
