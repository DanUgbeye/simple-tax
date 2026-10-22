import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";

const dataDir = process.env.DATA_DIR ?? path.resolve(import.meta.dirname, "..", "data");
fs.mkdirSync(path.join(dataDir, "uploads"), { recursive: true });
const sqlite = new Database(path.join(dataDir, "simple-tax.db"));
sqlite.pragma("journal_mode = WAL");
migrate(drizzle(sqlite), {
  migrationsFolder: path.resolve(import.meta.dirname, "..", "packages", "db", "drizzle"),
});
console.log("migrations applied");
sqlite.close();
