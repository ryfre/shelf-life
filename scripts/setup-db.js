// Create the tables and load demo data into the database in DATABASE_URL.
// Usage: npm run db:setup   (reads .env.local)
import { applySchema, getPool } from '../server/db.js'
import { todayIn } from '../server/dates.js'
import { seedDatabase } from '../server/seed.js'

const db = getPool()
try {
  await applySchema(db)
  console.log('Schema applied')
  if (!process.argv.includes('--schema-only')) {
    await seedDatabase(db, todayIn())
    const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM batches')
    console.log(`Demo data loaded (${rows[0].n} batches)`)
  }
} finally {
  await db.end()
}
