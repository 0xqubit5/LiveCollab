import { mkdirSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";

export type DbProvider = "postgres" | "sqlite";

const DEFAULT_SQLITE_PATH = path.join(process.cwd(), ".data", "livecollab.sqlite");

const globalForDb = globalThis as unknown as {
  liveCollabPgPool?: Pool;
  liveCollabSqliteDb?: DatabaseSync;
};

type SqliteModule = {
  DatabaseSync: typeof DatabaseSync;
};

export function resolveDbProvider(env: NodeJS.ProcessEnv = process.env): DbProvider {
  const explicit = env.DB_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === "postgres" || explicit === "sqlite") {
      return explicit;
    }
    throw new Error(
      `Invalid DB_PROVIDER "${env.DB_PROVIDER}". Expected "postgres" or "sqlite".`
    );
  }

  if (env.DATABASE_URL?.trim()) {
    return "postgres";
  }

  if (env.NODE_ENV === "production") {
    throw new Error(
      "No database configured for production. Set DATABASE_URL for external PostgreSQL (or set DB_PROVIDER=sqlite explicitly for single-node local storage)."
    );
  }

  return "sqlite";
}

export function getDbProvider(): DbProvider {
  return resolveDbProvider(process.env);
}

export function resolveSqlitePath(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.SQLITE_PATH?.trim();
  if (explicit) {
    return explicit;
  }
  const railwayVolume = env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (railwayVolume) {
    return path.join(railwayVolume, "livecollab.sqlite");
  }
  return DEFAULT_SQLITE_PATH;
}

function parsePoolMax(raw: string | undefined): number {
  const parsed = Number.parseInt(raw?.trim() ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 10;
  }
  return Math.min(parsed, 50);
}

function createPgPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add your PostgreSQL connection string to .env.local or switch DB_PROVIDER=sqlite for development."
    );
  }

  const sslEnabled = process.env.DATABASE_SSL?.trim().toLowerCase() === "true";
  const pool = new Pool({
    connectionString,
    ...(sslEnabled ? { ssl: { rejectUnauthorized: true } } : {}),
    max: parsePoolMax(process.env.DATABASE_POOL_MAX),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });

  pool.on("error", (err) => {
    console.error("Unexpected PostgreSQL pool error:", err);
  });

  return pool;
}

function createSqliteDb(): DatabaseSync {
  const sqliteModule = (
    process as unknown as { getBuiltinModule?: (id: string) => unknown }
  ).getBuiltinModule?.("node:sqlite") as SqliteModule | undefined;

  if (!sqliteModule?.DatabaseSync) {
    throw new Error(
      "Built-in SQLite (node:sqlite) requires Node.js 22.13+ (or set DATABASE_URL for PostgreSQL)."
    );
  }

  const sqlitePath = resolveSqlitePath(process.env);
  if (sqlitePath !== ":memory:") {
    mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }

  const db = new sqliteModule.DatabaseSync(sqlitePath);
  db.exec(
    [
      "PRAGMA journal_mode = WAL;",
      "PRAGMA synchronous = NORMAL;",
      "PRAGMA busy_timeout = 5000;",
      "PRAGMA foreign_keys = ON;",
      "PRAGMA temp_store = MEMORY;",
      "PRAGMA cache_size = -8000;",
    ].join(" ")
  );
  return db;
}

export function getDatabase(): Pool | DatabaseSync {
  if (getDbProvider() === "postgres") {
    if (!globalForDb.liveCollabPgPool) {
      globalForDb.liveCollabPgPool = createPgPool();
    }
    return globalForDb.liveCollabPgPool;
  }

  if (!globalForDb.liveCollabSqliteDb) {
    globalForDb.liveCollabSqliteDb = createSqliteDb();
  }
  return globalForDb.liveCollabSqliteDb;
}

export async function closeDatabase(): Promise<void> {
  const pool = globalForDb.liveCollabPgPool;
  globalForDb.liveCollabPgPool = undefined;

  const sqliteDb = globalForDb.liveCollabSqliteDb;
  globalForDb.liveCollabSqliteDb = undefined;

  if (pool) {
    await pool.end();
  }
  if (sqliteDb) {
    try {
      sqliteDb.exec("PRAGMA optimize;");
    } catch {
      // Ignore optimizer errors during shutdown
    }
    sqliteDb.close();
  }
}
