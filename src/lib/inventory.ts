import type { Db } from "./db";
import { computeFifo, InsufficientStockError } from "./fifo";
import { isValidIsoDate } from "./dates";

export class ValidationError extends Error {
  constructor(message: string, public readonly field?: string) {
    super(message);
    this.name = "ValidationError";
  }
}

/**
 * Rebuilds FIFO allocations of ONE product from its full history.
 * Must be called inside a transaction (callers use db.transaction).
 */
export function recalculateProduct(db: Db, productId: string) {
  const lots = db
    .prepare(
      `SELECT id, received_on AS receivedOn, quantity, unit_cost_kop AS unitCostKop
         FROM purchase_lots WHERE product_id = ?`,
    )
    .all(productId) as { id: number; receivedOn: string; quantity: number; unitCostKop: number }[];
  const sales = db
    .prepare(`SELECT id, sold_on AS soldOn, quantity FROM sales WHERE product_id = ?`)
    .all(productId) as { id: number; soldOn: string; quantity: number }[];

  const allocations = computeFifo(lots, sales); // throws InsufficientStockError

  db.prepare(`DELETE FROM fifo_allocations WHERE sale_id IN (SELECT id FROM sales WHERE product_id = ?)`).run(productId);
  const ins = db.prepare(
    `INSERT INTO fifo_allocations (sale_id, lot_id, quantity, unit_cost_kop) VALUES (?, ?, ?, ?)`,
  );
  for (const a of allocations) ins.run(a.saleId, a.lotId, a.quantity, a.unitCostKop);
}

export interface ReceiptInput {
  receivedOn: string;
  productId: string;
  quantity: number;
  unitCostKop: number;
  sourceRef?: string;
}

export interface SaleInput {
  soldOn: string;
  marketplaceId: number;
  productId: string;
  quantity: number;
  unitPriceKop: number;
  commissionKop: number;
  logisticsKop: number;
  advertisingKop: number;
  sourceRef?: string;
}

function requireInt(v: unknown, field: string, min: number, label: string) {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min) {
    throw new ValidationError(`${label}: ${min > 0 ? "целое число больше нуля" : "целое неотрицательное число"}`, field);
  }
}

function requireProduct(db: Db, productId: string) {
  if (!db.prepare(`SELECT 1 FROM products WHERE id = ?`).get(productId)) {
    throw new ValidationError("Товар не найден", "productId");
  }
}

export function addReceipt(db: Db, input: ReceiptInput): { id: number; created: boolean } {
  if (!isValidIsoDate(input.receivedOn)) throw new ValidationError("Некорректная дата", "receivedOn");
  requireInt(input.quantity, "quantity", 1, "Количество");
  requireInt(input.unitCostKop, "unitCostKop", 0, "Закупочная цена");

  return db.transaction(() => {
    requireProduct(db, input.productId);
    if (input.sourceRef) {
      const ex = db.prepare(`SELECT id FROM purchase_lots WHERE source_ref = ?`).get(input.sourceRef) as
        | { id: number }
        | undefined;
      if (ex) return { id: ex.id, created: false };
    }
    const r = db
      .prepare(
        `INSERT INTO purchase_lots (product_id, received_on, quantity, unit_cost_kop, source_ref) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(input.productId, input.receivedOn, input.quantity, input.unitCostKop, input.sourceRef ?? null);
    recalculateProduct(db, input.productId);
    return { id: Number(r.lastInsertRowid), created: true };
  })();
}

export function addSale(db: Db, input: SaleInput): { id: number; created: boolean } {
  if (!isValidIsoDate(input.soldOn)) throw new ValidationError("Некорректная дата", "soldOn");
  requireInt(input.quantity, "quantity", 1, "Количество");
  requireInt(input.unitPriceKop, "unitPriceKop", 0, "Цена продажи");
  requireInt(input.commissionKop, "commissionKop", 0, "Комиссия");
  requireInt(input.logisticsKop, "logisticsKop", 0, "Логистика");
  requireInt(input.advertisingKop, "advertisingKop", 0, "Реклама");

  return db.transaction(() => {
    requireProduct(db, input.productId);
    if (!db.prepare(`SELECT 1 FROM marketplaces WHERE id = ?`).get(input.marketplaceId)) {
      throw new ValidationError("Маркетплейс не найден", "marketplaceId");
    }
    if (input.sourceRef) {
      const ex = db
        .prepare(`SELECT id FROM sales WHERE marketplace_id = ? AND source_ref = ?`)
        .get(input.marketplaceId, input.sourceRef) as { id: number } | undefined;
      if (ex) return { id: ex.id, created: false };
    }
    const listing = db
      .prepare(`SELECT id FROM marketplace_listings WHERE product_id = ? AND marketplace_id = ?`)
      .get(input.productId, input.marketplaceId) as { id: number } | undefined;
    const r = db
      .prepare(
        `INSERT INTO sales (product_id, marketplace_id, listing_id, sold_on, quantity, unit_price_kop, source_ref)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.productId,
        input.marketplaceId,
        listing?.id ?? null,
        input.soldOn,
        input.quantity,
        input.unitPriceKop,
        input.sourceRef ?? null,
      );
    const saleId = Number(r.lastInsertRowid);
    const ie = db.prepare(`INSERT INTO sale_expenses (sale_id, expense_type, amount_kop) VALUES (?, ?, ?)`);
    ie.run(saleId, "commission", input.commissionKop);
    ie.run(saleId, "logistics", input.logisticsKop);
    ie.run(saleId, "advertising", input.advertisingKop);
    try {
      recalculateProduct(db, input.productId);
    } catch (e) {
      if (e instanceof InsufficientStockError) {
        throw new ValidationError(
          e.saleId === saleId
            ? `Нельзя продать ${input.quantity} шт.: ${e.message}`
            : `Операция нарушит остатки: более поздняя продажа №${e.saleId} останется без товара. ${e.message}`,
          "quantity",
        );
      }
      throw e;
    }
    return { id: saleId, created: true };
  })();
}
