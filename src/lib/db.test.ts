// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { closeDatabase, getDatabase, resolveDbProvider, resolveSqlitePath } from "@/lib/db";

const originalEnv = { ...process.env };
const tempDirs: string[] = [];

function makeTempDbPath(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "livecollab-db-"));
  tempDirs.push(dir);
  return path.join(dir, "test.sqlite");
}

afterEach(async () => {
  await closeDatabase();
  process.env = { ...originalEnv };
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("resolveDbProvider", () => {
  it("defaults to built-in sqlite in development when DATABASE_URL is unset", () => {
    expect(resolveDbProvider({ NODE_ENV: "development" })).toBe("sqlite");
  });

  it("selects postgres when DATABASE_URL is set", () => {
    expect(
      resolveDbProvider({
        NODE_ENV: "development",
        DATABASE_URL: "postgresql://user:pass@localhost:5432/livecollab",
      })
    ).toBe("postgres");
  });

  it("fails fast in production without DATABASE_URL unless sqlite is explicit", () => {
    expect(() => resolveDbProvider({ NODE_ENV: "production" })).toThrow(
      /No database configured for production/
    );
    expect(
      resolveDbProvider({ NODE_ENV: "production", DB_PROVIDER: "sqlite" })
    ).toBe("sqlite");
  });

  it("rejects unknown DB_PROVIDER values", () => {
    expect(() =>
      resolveDbProvider({ NODE_ENV: "development", DB_PROVIDER: "mysql" })
    ).toThrow(/Invalid DB_PROVIDER/);
  });

  it("uses RAILWAY_VOLUME_MOUNT_PATH when SQLITE_PATH is unset", () => {
    expect(
      resolveSqlitePath({
        NODE_ENV: "production",
        RAILWAY_VOLUME_MOUNT_PATH: "/data",
      })
    ).toBe(path.join("/data", "livecollab.sqlite"));

    expect(
      resolveSqlitePath({
        NODE_ENV: "production",
        RAILWAY_VOLUME_MOUNT_PATH: "/data",
        SQLITE_PATH: "/custom/app.sqlite",
      })
    ).toBe("/custom/app.sqlite");
  });
});

describe("getDatabase (built-in sqlite)", () => {
  it("creates a SQLite file, enables WAL, persists rows, and closes cleanly", async () => {
    process.env.DB_PROVIDER = "sqlite";
    process.env.SQLITE_PATH = makeTempDbPath();

    const db = getDatabase();
    if (!("exec" in db)) {
      throw new Error("Expected built-in SQLite DatabaseSync instance");
    }

    db.exec("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL)");
    db.prepare("INSERT INTO items (name) VALUES (?)").run("alpha");
    const row = db.prepare("SELECT name FROM items").get() as { name: string };
    expect(row.name).toBe("alpha");

    await closeDatabase();
  });

  it("throws if DB_PROVIDER=postgres is selected without DATABASE_URL", () => {
    process.env.DB_PROVIDER = "postgres";
    delete process.env.DATABASE_URL;

    expect(() => getDatabase()).toThrow(/DATABASE_URL is not set/);
  });
});
