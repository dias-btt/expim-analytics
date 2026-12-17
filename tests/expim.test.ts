import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb, type Db } from "@/lib/db";
import { seed } from "@/lib/seed";
import { computeFifo } from "@/lib/fifo";
import { addReceipt, addSale, ValidationError } from "@/lib/inventory";
import { overview, reportBy, saleDetail, inventoryLots, stockByProduct } from "@/lib/reports";

const F = "2026-12-01", T = "2026-12-31";
const rub = (k: number) => k / 100;
let db: Db;
beforeEach(() => {
  db = openDb(":memory:");
  seed(db);
});

describe("FIFO", () => {
  it("allocates across several lots and both marketplaces", () => {
    const d1 = saleDetail(db, 1)!;
    expect(d1.allocations.map((a) => [a.quantity, rub(a.unitCostKop)])).toEqual([[1, 800], [1, 1000]]);
    expect(rub(d1.revenueKop)).toBe(3000);
    expect(rub(d1.cogsKop)).toBe(1800);
    expect(rub(d1.expensesKop)).toBe(550);
    expect(rub(d1.profitKop)).toBe(650);
    const d2 = saleDetail(db, 2)!; // WB, same shared pool
    expect(d2.marketplaceCode).toBe("wb");
    expect(d2.allocations.map((a) => [a.quantity, rub(a.unitCostKop)])).toEqual([[1, 1000]]);
    expect([rub(d2.revenueKop), rub(d2.cogsKop), rub(d2.expensesKop), rub(d2.profitKop)]).toEqual([1500, 1000, 300, 200]);
    const d3 = saleDetail(db, 3)!;
    expect([rub(d3.revenueKop), rub(d3.cogsKop), rub(d3.expensesKop), rub(d3.profitKop)]).toEqual([2400, 1200, 440, 760]);
  });

  it("is deterministic and never uses stock received after the sale; same-day receipt precedes sale", () => {
    const lots = [
      { id: 2, receivedOn: "2026-01-02", quantity: 1, unitCostKop: 200 },
      { id: 1, receivedOn: "2026-01-02", quantity: 1, unitCostKop: 100 },
      { id: 3, receivedOn: "2026-01-05", quantity: 5, unitCostKop: 999 },
    ];
    const sales = [{ id: 1, soldOn: "2026-01-02", quantity: 2 }];
    const a = computeFifo(lots, sales);
    expect(a.map((x) => x.lotId)).toEqual([1, 2]); // id tie-break, lot 3 untouched
    expect(computeFifo([...lots].reverse(), sales)).toEqual(a);
    expect(() => computeFifo(lots, [{ id: 1, soldOn: "2026-01-03", quantity: 3 }])).toThrow(/Недостаточно/);
  });
});

describe("Baseline reports", () => {
  it("matches acceptance totals, inventory and groupings", () => {
    const o = overview(db, F, T);
    const t = o.totals;
    expect(rub(t.revenueKop)).toBe(6900);
    expect(rub(t.cogsKop)).toBe(4000);
    expect([rub(t.commissionKop), rub(t.logisticsKop), rub(t.advertisingKop), rub(t.expensesKop)]).toEqual([690, 270, 330, 1290]);
    expect(rub(t.profitKop)).toBe(1610);
    expect(t.marginPct).toBeCloseTo(23.3333, 4);
    expect(o.inventoryUnits).toBe(4);
    expect(rub(o.inventoryValueKop)).toBe(2800);
    expect(o.purchasedQty).toBe(9);
    expect(t.soldQty).toBe(5);

    const p = Object.fromEntries(o.byProduct.map((x) => [x.key, x]));
    expect([rub(p["PRD-A"].revenueKop), rub(p["PRD-A"].cogsKop), rub(p["PRD-A"].expensesKop), rub(p["PRD-A"].profitKop)]).toEqual([4500, 2800, 850, 850]);
    expect(p["PRD-A"].marginPct).toBeCloseTo(18.8889, 4);
    expect([p["PRD-A"].remainingUnits, rub(p["PRD-A"].remainingValueKop)]).toEqual([1, 1000]);
    expect([rub(p["PRD-B"].revenueKop), rub(p["PRD-B"].cogsKop), rub(p["PRD-B"].expensesKop), rub(p["PRD-B"].profitKop)]).toEqual([2400, 1200, 440, 760]);
    expect(p["PRD-B"].marginPct).toBeCloseTo(31.6667, 4);
    expect([p["PRD-B"].remainingUnits, rub(p["PRD-B"].remainingValueKop)]).toEqual([3, 1800]);

    const m = Object.fromEntries(o.byMarketplace.map((x) => [x.key, x]));
    expect([rub(m.ozon.revenueKop), rub(m.ozon.cogsKop), rub(m.ozon.expensesKop), rub(m.ozon.profitKop)]).toEqual([5400, 3000, 990, 1410]);
    expect(m.ozon.marginPct).toBeCloseTo(26.1111, 4);
    expect([rub(m.wb.revenueKop), rub(m.wb.cogsKop), rub(m.wb.expensesKop), rub(m.wb.profitKop)]).toEqual([1500, 1000, 300, 200]);
    expect(m.wb.marginPct).toBeCloseTo(13.3333, 4);
  });

  it("does not double count expenses of a sale that spans several lots", () => {
    // sale #1 has 2 allocations; its 550 RUB expenses must be counted once
    expect(rub(reportBy(db, "overall", F, T)[0].expensesKop)).toBe(1290);
    // demonstration of the fan-out the pre-aggregation avoids: naive double join inflates expenses
    const naive = db.prepare(
      `SELECT SUM(e.amount_kop) v FROM sales s JOIN fifo_allocations a ON a.sale_id = s.id JOIN sale_expenses e ON e.sale_id = s.id`,
    ).get() as { v: number };
    expect(rub(naive.v)).toBe(1840);
  });

  it("period filter keeps historical FIFO; inventory is as-of the end date; zero revenue gives null margin", () => {
    const r = reportBy(db, "overall", "2026-12-06", "2026-12-06")[0]; // only the WB sale
    expect(rub(r.cogsKop)).toBe(1000); // still the 1000 lot, not the 800 one
    expect(rub(r.profitKop)).toBe(200);
    expect(stockByProduct(db, "2026-12-04").map((s) => [s.productId, s.units, rub(s.valueKop)])).toEqual([["PRD-A", 4, 3800], ["PRD-B", 5, 3000]]);
    expect(inventoryLots(db, "2026-12-05").filter((l) => l.productId === "PRD-A").map((l) => l.remaining)).toEqual([0, 2]);
    expect(stockByProduct(db, "2026-11-30").every((s) => s.units === 0)).toBe(true);
    const empty = reportBy(db, "overall", "2026-11-01", "2026-11-30")[0];
    expect(empty.revenueKop).toBe(0);
    expect(empty.marginPct).toBeNull();
  });
});

describe("Mutations", () => {
  const sale = (over: Partial<Parameters<typeof addSale>[1]> = {}) => ({
    soldOn: "2026-12-10", marketplaceId: 1, productId: "PRD-A", quantity: 1, unitPriceKop: 150000,
    commissionKop: 0, logisticsKop: 0, advertisingKop: 0, ...over,
  });
  const snapshot = () => JSON.stringify([
    db.prepare("SELECT * FROM fifo_allocations ORDER BY id").all(),
    db.prepare("SELECT COUNT(*) n FROM sales").get(),
    db.prepare("SELECT COUNT(*) n FROM sale_expenses").get(),
  ]);

  it("rejects overselling and rolls back everything", () => {
    const before = snapshot();
    expect(() => addSale(db, sale({ quantity: 2 }))).toThrow(ValidationError);
    expect(snapshot()).toBe(before);
  });

  it("rejects invalid input", () => {
    expect(() => addSale(db, sale({ quantity: 0 }))).toThrow(ValidationError);
    expect(() => addSale(db, sale({ soldOn: "2026-13-40" }))).toThrow(ValidationError);
    expect(() => addReceipt(db, { receivedOn: "2026-12-10", productId: "NOPE", quantity: 1, unitCostKop: 1 })).toThrow(/Товар/);
  });

  it("a backdated sale re-allocates later sales chronologically", () => {
    // Sell 1 unit of A on 02.12 (only the 800 lot exists then). Sale#1 (05.12, qty 2) must now take 1000+1000.
    addSale(db, sale({ soldOn: "2026-12-02" }));
    expect(saleDetail(db, 4)!.allocations.map((a) => [a.quantity, rub(a.unitCostKop)])).toEqual([[1, 800]]);
    expect(saleDetail(db, 1)!.allocations.map((a) => [a.quantity, rub(a.unitCostKop)])).toEqual([[2, 1000]]);
    expect(rub(saleDetail(db, 1)!.cogsKop)).toBe(2000);
    expect(rub(overview(db, F, T).totals.cogsKop)).toBe(5000); // 800 + 2000 + 1000 (A) + 1200 (B)
  });

  it("rejects a backdated sale that would starve a later sale, leaving state untouched", () => {
    const before = snapshot();
    // 3 units of A on 03.12 (stock 4 incl. the 03.12 receipt) leaves 1 -> later sales (3 units) fail
    expect(() => addSale(db, sale({ soldOn: "2026-12-03", quantity: 2 }))).toThrow(/более поздняя продажа/);
    expect(snapshot()).toBe(before);
  });

  it("a backdated receipt is applied to earlier-dated sales and is idempotent by source_ref", () => {
    addReceipt(db, { receivedOn: "2026-11-20", productId: "PRD-A", quantity: 1, unitCostKop: 50000, sourceRef: "x1" });
    addReceipt(db, { receivedOn: "2026-11-20", productId: "PRD-A", quantity: 1, unitCostKop: 50000, sourceRef: "x1" });
    expect(saleDetail(db, 1)!.allocations.map((a) => [a.quantity, rub(a.unitCostKop)])).toEqual([[1, 500], [1, 800]]);
    expect(overview(db, F, T).inventoryUnits).toBe(5);
    seed(db); // repeated seeding does not duplicate
    expect((db.prepare("SELECT COUNT(*) n FROM purchase_lots").get() as { n: number }).n).toBe(4);
  });

  it("persists across restarts", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "expim-")), "t.db");
    const a = openDb(file);
    seed(a);
    a.close();
    const b = openDb(file);
    seed(b);
    expect(rub(overview(b, F, T).totals.profitKop)).toBe(1610);
    b.close();
  });
});
