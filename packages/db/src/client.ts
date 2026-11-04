import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import * as schema from "./schema.js";

export * from "./schema.js";

const openHandles = new Map<string, Database.Database>();

function getSqlite(dataDir: string): Database.Database {
  const file = path.join(dataDir, "simple-tax.db");
  // Reuse an existing handle for the same file — dev watchers reload modules,
  // and each fresh handle would eventually exhaust file descriptors.
  let sqlite = openHandles.get(file);
  if (!sqlite) {
    fs.mkdirSync(path.join(dataDir, "uploads"), { recursive: true });
    sqlite = new Database(file);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    openHandles.set(file, sqlite);
  }
  return sqlite;
}

export function uploadsDir(dataDir: string): string {
  return path.join(dataDir, "uploads");
}

export function createDb(dataDir: string) {
  return drizzle(getSqlite(dataDir), { schema });
}

export type Db = ReturnType<typeof createDb>;

/**
 * Applies pending migrations. The API calls this on startup so a local
 * install upgrades itself; `pnpm db:migrate` does the same from the CLI.
 */
export function migrateDb(dataDir: string) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const folder = [path.join(here, "drizzle"), path.join(here, "..", "drizzle")].find((p) => fs.existsSync(path.join(p, "meta", "_journal.json")));
  if (!folder) throw new Error("Migrations folder not found next to @simple-tax/db.");
  migrate(drizzle(getSqlite(dataDir)), { migrationsFolder: folder });
}

/** Raw handle for maintenance work (legacy import, backup) that drizzle can't express. */
export function rawSqlite(dataDir: string): Database.Database {
  return getSqlite(dataDir);
}
