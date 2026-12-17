import type { Db } from "./db";
import { marginPct } from "./money";

export interface Metrics {
  revenueKop: number;
  cogsKop: number;
  commissionKop: number;
  logisticsKop: number;
  advertisingKop: number;
  expensesKop: number;
  profitKop: number;
  marginPct: number | null;
  soldQty: number;
}
export interface GroupRow extends Metrics {
  key: string;
  name: string;
}

/**
 * Per-sale facts. FIFO allocations and expenses are pre-aggregated SEPARATELY
 * (one row per sale each) before joining to sales, so a sale that consumed
 * several lots and has several expense rows is never multiplied (no join fan-out).
 * All values are bound parameters; the period filters sales by sold_on only —
 * FIFO itself is always computed over full history.
 */
const SALE_FACTS_CTE = `
WITH alloc AS (
  SELECT sale_id, SUM(quantity * unit_cost_kop) AS cogs_kop
    FROM fifo_allocations
   GROUP BY sale_id
),
exp AS (
  SELECT sale_id,
         SUM(CASE WHEN expense_type = 'commission'  THEN amount_kop ELSE 0 END) AS commission_kop,
         SUM(CASE WHEN expense_type = 'logistics'   THEN amount_kop ELSE 0 END) AS logistics_kop,
         SUM(CASE WHEN expense_type = 'advertising' THEN amount_kop ELSE 0 END) AS advertising_kop
    FROM sale_expenses
   GROUP BY sale_id
),
facts AS (
  SELECT s.id AS sale_id, s.product_id, s.marketplace_id, s.sold_on, s.quantity,
         s.quantity * s.unit_price_kop        AS revenue_kop,
         COALESCE(alloc.cogs_kop, 0)          AS cogs_kop,
         COALESCE(exp.commission_kop, 0)      AS commission_kop,
         COALESCE(exp.logistics_kop, 0)       AS logistics_kop,
         COALESCE(exp.advertising_kop, 0)     AS advertising_kop
    FROM sales s
    LEFT JOIN alloc ON alloc.sale_id = s.id
    LEFT JOIN exp   ON exp.sale_id   = s.id
   WHERE s.sold_on BETWEEN @from AND @to
)`;

const AGG = `
  COALESCE(SUM(f.revenue_kop), 0)     AS revenue_kop,
  COALESCE(SUM(f.cogs_kop), 0)        AS cogs_kop,
  COALESCE(SUM(f.commission_kop), 0)  AS commission_kop,
  COALESCE(SUM(f.logistics_kop), 0)   AS logistics_kop,
  COALESCE(SUM(f.advertising_kop), 0) AS advertising_kop,
  COALESCE(SUM(f.quantity), 0)        AS sold_qty`;

export const REPORT_SQL = {
  overall: `${SALE_FACTS_CTE}
    SELECT 'all' AS key, 'Всего' AS name, ${AGG} FROM facts f`,
  product: `${SALE_FACTS_CTE}
    SELECT p.id AS key, p.name AS name, ${AGG}
      FROM products p
      LEFT JOIN facts f ON f.product_id = p.id
     GROUP BY p.id, p.name
     ORDER BY p.name`,
  marketplace: `${SALE_FACTS_CTE}
    SELECT m.code AS key, m.name AS name, ${AGG}
      FROM marketplaces m
      LEFT JOIN facts f ON f.marketplace_id = m.id
     GROUP BY m.id, m.name
     ORDER BY m.id`,
  sale: `${SALE_FACTS_CTE}
    SELECT CAST(f.sale_id AS TEXT) AS key, '' AS name, ${AGG} FROM facts f GROUP BY f.sale_id`,
} as const;

type Raw = {
  key: string;
  name: string;
  revenue_kop: number;
  cogs_kop: number;
  commission_kop: number;
  logistics_kop: number;
  advertising_kop: number;
  sold_qty: number;
};

function toRow(r: Raw): GroupRow {
  const expensesKop = r.commission_kop + r.logistics_kop + r.advertising_kop;
  const profitKop = r.revenue_kop - r.cogs_kop - expensesKop;
  return {
    key: r.key,
    name: r.name,
    revenueKop: r.revenue_kop,
    cogsKop: r.cogs_kop,
    commissionKop: r.commission_kop,
    logisticsKop: r.logistics_kop,
    advertisingKop: r.advertising_kop,
    expensesKop,
    profitKop,
    marginPct: marginPct(profitKop, r.revenue_kop),
    soldQty: r.sold_qty,
  };
}

export function reportBy(db: Db, dim: keyof typeof REPORT_SQL, from: string, to: string): GroupRow[] {
  return (db.prepare(REPORT_SQL[dim]).all({ from, to }) as Raw[]).map(toRow);
}

export interface InventoryLot {
  lotId: number;
  productId: string;
  productName: string;
  receivedOn: string;
  quantity: number;
  remaining: number;
  unitCostKop: number;
  remainingValueKop: number;
}

/** As-of inventory: lots received <= asOf, minus allocations of sales with sold_on <= asOf. */
export const INVENTORY_SQL = `
WITH consumed AS (
  SELECT a.lot_id, SUM(a.quantity) AS qty
    FROM fifo_allocations a
    JOIN sales s ON s.id = a.sale_id
   WHERE s.sold_on <= @asOf
   GROUP BY a.lot_id
)
SELECT l.id AS lot_id, l.product_id, p.name AS product_name, l.received_on, l.quantity,
       l.quantity - COALESCE(c.qty, 0) AS remaining, l.unit_cost_kop
  FROM purchase_lots l
  JOIN products p ON p.id = l.product_id
  LEFT JOIN consumed c ON c.lot_id = l.id
 WHERE l.received_on <= @asOf
 ORDER BY p.name, l.received_on, l.id`;

export function inventoryLots(db: Db, asOf: string): InventoryLot[] {
  const rows = db.prepare(INVENTORY_SQL).all({ asOf }) as {
    lot_id: number; product_id: string; product_name: string; received_on: string;
    quantity: number; remaining: number; unit_cost_kop: number;
  }[];
  return rows.map((r) => ({
    lotId: r.lot_id,
    productId: r.product_id,
    productName: r.product_name,
    receivedOn: r.received_on,
    quantity: r.quantity,
    remaining: r.remaining,
    unitCostKop: r.unit_cost_kop,
    remainingValueKop: r.remaining * r.unit_cost_kop,
  }));
}

export interface StockRow {
  productId: string;
  productName: string;
  units: number;
  valueKop: number;
}

export function stockByProduct(db: Db, asOf: string): StockRow[] {
  const products = db.prepare(`SELECT id, name FROM products ORDER BY name`).all() as { id: string; name: string }[];
  const lots = inventoryLots(db, asOf);
  return products.map((p) => {
    const mine = lots.filter((l) => l.productId === p.id);
    return {
      productId: p.id,
      productName: p.name,
      units: mine.reduce((s, l) => s + l.remaining, 0),
      valueKop: mine.reduce((s, l) => s + l.remainingValueKop, 0),
    };
  });
}

export interface ProductAnalytics extends GroupRow {
  purchasedQty: number;
  remainingUnits: number;
  remainingValueKop: number;
}

export function productAnalytics(db: Db, from: string, to: string): ProductAnalytics[] {
  const rows = reportBy(db, "product", from, to);
  const purchased = db
    .prepare(
      `SELECT product_id, SUM(quantity) AS qty FROM purchase_lots
        WHERE received_on BETWEEN @from AND @to GROUP BY product_id`,
    )
    .all({ from, to }) as { product_id: string; qty: number }[];
  const stock = stockByProduct(db, to);
  return rows.map((r) => {
    const st = stock.find((s) => s.productId === r.key);
    return {
      ...r,
      purchasedQty: purchased.find((p) => p.product_id === r.key)?.qty ?? 0,
      remainingUnits: st?.units ?? 0,
      remainingValueKop: st?.valueKop ?? 0,
    };
  });
}

export interface Overview {
  from: string;
  to: string;
  totals: Metrics;
  purchasedQty: number;
  inventoryUnits: number;
  inventoryValueKop: number;
  byProduct: ProductAnalytics[];
  byMarketplace: GroupRow[];
}

export function overview(db: Db, from: string, to: string): Overview {
  const [totals] = reportBy(db, "overall", from, to);
  const byProduct = productAnalytics(db, from, to);
  const stock = stockByProduct(db, to);
  return {
    from,
    to,
    totals,
    purchasedQty: byProduct.reduce((s, p) => s + p.purchasedQty, 0),
    inventoryUnits: stock.reduce((s, p) => s + p.units, 0),
    inventoryValueKop: stock.reduce((s, p) => s + p.valueKop, 0),
    byProduct,
    byMarketplace: reportBy(db, "marketplace", from, to),
  };
}

export interface SaleRow extends Metrics {
  id: number;
  soldOn: string;
  productId: string;
  productName: string;
  marketplaceCode: string;
  marketplaceName: string;
  quantity: number;
  unitPriceKop: number;
}

/** Sales list (all, or in range) with per-sale financials, still via the pre-aggregated per-sale query. */
export function listSales(db: Db, from = "0000-01-01", to = "9999-12-31", productId?: string): SaleRow[] {
  const fin = new Map(reportBy(db, "sale", from, to).map((r) => [Number(r.key), r]));
  const rows = db
    .prepare(
      `SELECT s.id, s.sold_on, s.product_id, p.name AS product_name, m.code AS mp_code, m.name AS mp_name,
              s.quantity, s.unit_price_kop
         FROM sales s JOIN products p ON p.id = s.product_id JOIN marketplaces m ON m.id = s.marketplace_id
        WHERE s.sold_on BETWEEN @from AND @to AND (@productId IS NULL OR s.product_id = @productId)
        ORDER BY s.sold_on, s.id`,
    )
    .all({ from, to, productId: productId ?? null }) as {
    id: number; sold_on: string; product_id: string; product_name: string; mp_code: string; mp_name: string;
    quantity: number; unit_price_kop: number;
  }[];
  return rows.map((r) => {
    const f = fin.get(r.id)!;
    return {
      ...f,
      id: r.id,
      soldOn: r.sold_on,
      productId: r.product_id,
      productName: r.product_name,
      marketplaceCode: r.mp_code,
      marketplaceName: r.mp_name,
      quantity: r.quantity,
      unitPriceKop: r.unit_price_kop,
    };
  });
}

export interface SaleDetail extends SaleRow {
  allocations: { lotId: number; receivedOn: string; quantity: number; unitCostKop: number; totalKop: number }[];
}

export function saleDetail(db: Db, id: number): SaleDetail | null {
  const base = listSales(db).find((s) => s.id === id);
  if (!base) return null;
  const allocations = db
    .prepare(
      `SELECT a.lot_id, l.received_on, a.quantity, a.unit_cost_kop
         FROM fifo_allocations a JOIN purchase_lots l ON l.id = a.lot_id
        WHERE a.sale_id = ? ORDER BY l.received_on, l.id`,
    )
    .all(id) as { lot_id: number; received_on: string; quantity: number; unit_cost_kop: number }[];
  return {
    ...base,
    allocations: allocations.map((a) => ({
      lotId: a.lot_id,
      receivedOn: a.received_on,
      quantity: a.quantity,
      unitCostKop: a.unit_cost_kop,
      totalKop: a.quantity * a.unit_cost_kop,
    })),
  };
}

export function listReceipts(db: Db) {
  return db
    .prepare(
      `SELECT l.id, l.received_on AS receivedOn, l.product_id AS productId, p.name AS productName,
              l.quantity, l.unit_cost_kop AS unitCostKop, l.quantity * l.unit_cost_kop AS totalKop
         FROM purchase_lots l JOIN products p ON p.id = l.product_id
        ORDER BY l.received_on, l.id`,
    )
    .all() as {
    id: number; receivedOn: string; productId: string; productName: string;
    quantity: number; unitCostKop: number; totalKop: number;
  }[];
}

export function listProducts(db: Db) {
  return db.prepare(`SELECT id, name FROM products ORDER BY name`).all() as { id: string; name: string }[];
}
export function listMarketplaces(db: Db) {
  return db.prepare(`SELECT id, code, name FROM marketplaces ORDER BY id`).all() as {
    id: number; code: string; name: string;
  }[];
}
