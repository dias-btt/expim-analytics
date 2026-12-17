import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type Db = Database.Database;

export function applySchema(db: Db) {
  const sql = fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");
  db.exec(sql);
}

export function openDb(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  applySchema(db);
  return db;
}

export function dbPath() {
  return process.env.EXPIM_DB_PATH ?? path.join(process.cwd(), "data", "expim.db");
}

const g = globalThis as unknown as { __expimDb?: Db };

export function getDb(): Db {
  if (!g.__expimDb) g.__expimDb = openDb(dbPath());
  return g.__expimDb;
}
