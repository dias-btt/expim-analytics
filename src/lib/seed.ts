import type { Db } from "./db";
import { addReceipt, addSale } from "./inventory";
import { rubToKop } from "./money";

/**
 * Supplied test data. Dates are dd.mm of December; the year 2026 is an assumption.
 * Idempotent: every operation has a stable source_ref, repeated runs insert nothing new.
 */
export function seed(db: Db) {
  db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO products (id, name) VALUES ('PRD-A', 'Товар А'), ('PRD-B', 'Товар Б')`).run();
    db.prepare(`INSERT OR IGNORE INTO marketplaces (id, code, name) VALUES (1, 'ozon', 'Ozon'), (2, 'wb', 'Wildberries')`).run();
    db.prepare(
      `INSERT OR IGNORE INTO expense_types (code, name, sort) VALUES
       ('commission','Комиссия',1), ('logistics','Логистика',2), ('advertising','Реклама',3)`,
    ).run();
    // Listings without external ids: real marketplace identifiers are not part of the supplied data.
    db.prepare(
      `INSERT OR IGNORE INTO marketplace_listings (product_id, marketplace_id) VALUES
       ('PRD-A',1), ('PRD-A',2), ('PRD-B',1)`,
    ).run();

    const R = (ref: string, date: string, p: string, q: number, c: number) =>
      addReceipt(db, { sourceRef: ref, receivedOn: date, productId: p, quantity: q, unitCostKop: rubToKop(c) });
    R("seed:receipt:1", "2026-12-01", "PRD-A", 1, 800);
    R("seed:receipt:2", "2026-12-03", "PRD-A", 3, 1000);
    R("seed:receipt:3", "2026-12-04", "PRD-B", 5, 600);

    const S = (ref: string, date: string, mp: number, p: string, q: number, price: number, com: number, log: number, adv: number) =>
      addSale(db, {
        sourceRef: ref, soldOn: date, marketplaceId: mp, productId: p, quantity: q, unitPriceKop: rubToKop(price),
        commissionKop: rubToKop(com), logisticsKop: rubToKop(log), advertisingKop: rubToKop(adv),
      });
    S("seed:sale:1", "2026-12-05", 1, "PRD-A", 2, 1500, 300, 100, 150);
    S("seed:sale:2", "2026-12-06", 2, "PRD-A", 1, 1500, 150, 50, 100);
    S("seed:sale:3", "2026-12-07", 1, "PRD-B", 2, 1200, 240, 120, 80);
  })();
}
