import { readFile } from 'node:fs/promises'
import pg from 'pg'

// Return DATE columns as 'YYYY-MM-DD' strings instead of JS Dates at local midnight.
pg.types.setTypeParser(1082, (value) => value)

let pool

/** Shared connection pool, created on first use (one per serverless instance). */
export function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL is not set')
    pool = new pg.Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000 })
  }
  return pool
}

/** Run `fn(client)` inside a transaction; rolls back if it throws. */
export async function withTransaction(db, fn) {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

export async function applySchema(db) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  await db.query(sql)
}

/** An in-memory Postgres (pg-mem) for tests and for running locally without a database. */
export async function createMemoryDb() {
  const { newDb } = await import('pg-mem')
  const mem = newDb()
  const { Pool } = mem.adapters.createPg()
  const db = new Pool()
  await applySchema(db)
  return db
}
