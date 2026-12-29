import { Pool } from "pg";

const globalForPg = globalThis as unknown as {
  liveCollabPgPool?: Pool;
};

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add your PostgreSQL connection string to .env.local."
    );
  }

  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  pool.on("error", (err) => {
    console.error("Unexpected PostgreSQL pool error:", err);
  });

  return pool;
}

export function getDbPool(): Pool {
  if (!globalForPg.liveCollabPgPool) {
    globalForPg.liveCollabPgPool = createPool();
  }
  return globalForPg.liveCollabPgPool;
}

export async function closeDbPool(): Promise<void> {
  const pool = globalForPg.liveCollabPgPool;
  if (pool) {
    globalForPg.liveCollabPgPool = undefined;
    await pool.end();
  }
}
