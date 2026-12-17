import fs from "node:fs";
import { dbPath, openDb } from "../src/lib/db";
import { seed } from "../src/lib/seed";

const file = dbPath();
if (process.argv.includes("--reset")) {
  for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
  console.log("База удалена:", file);
}
const db = openDb(file);
seed(db);
const c = (t: string) => (db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n;
console.log(`База готова: ${file}`);
console.log(`  поступлений: ${c("purchase_lots")}, продаж: ${c("sales")}, FIFO-списаний: ${c("fifo_allocations")}`);
db.close();
