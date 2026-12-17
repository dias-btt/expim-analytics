/**
 * Pure FIFO engine. No I/O, no database.
 *
 * Event ordering (deterministic):
 *   1. date ascending
 *   2. same date: RECEIPTS BEFORE SALES (assumption: goods received during a day
 *      are available for sales of that same day)
 *   3. same date and kind: ascending id (insertion order)
 *
 * A sale only ever sees lots already processed, so stock received after a sale
 * can never be allocated to it. Negative inventory is impossible: a shortage
 * throws InsufficientStockError.
 */

export interface LotIn {
  id: number;
  receivedOn: string;
  quantity: number;
  unitCostKop: number;
}
export interface SaleIn {
  id: number;
  soldOn: string;
  quantity: number;
}
export interface Allocation {
  saleId: number;
  lotId: number;
  quantity: number;
  unitCostKop: number;
}

export class InsufficientStockError extends Error {
  constructor(
    public readonly saleId: number,
    public readonly soldOn: string,
    public readonly requested: number,
    public readonly available: number,
  ) {
    super(
      `Недостаточно остатка на ${soldOn.split("-").reverse().join(".")}: требуется ${requested} шт., доступно ${available} шт.`,
    );
    this.name = "InsufficientStockError";
  }
}

type Event =
  | { kind: 0; date: string; id: number; lot: LotIn }
  | { kind: 1; date: string; id: number; sale: SaleIn };

export function computeFifo(lots: LotIn[], sales: SaleIn[]): Allocation[] {
  const events: Event[] = [
    ...lots.map((lot): Event => ({ kind: 0, date: lot.receivedOn, id: lot.id, lot })),
    ...sales.map((sale): Event => ({ kind: 1, date: sale.soldOn, id: sale.id, sale })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind - b.kind || a.id - b.id));

  const queue: { lot: LotIn; remaining: number }[] = [];
  const out: Allocation[] = [];

  for (const ev of events) {
    if (ev.kind === 0) {
      queue.push({ lot: ev.lot, remaining: ev.lot.quantity });
      continue;
    }
    const { sale } = ev;
    const available = queue.reduce((s, q) => s + q.remaining, 0);
    if (available < sale.quantity) {
      throw new InsufficientStockError(sale.id, sale.soldOn, sale.quantity, available);
    }
    let need = sale.quantity;
    for (const q of queue) {
      if (need === 0) break;
      if (q.remaining === 0) continue;
      const take = Math.min(q.remaining, need);
      q.remaining -= take;
      need -= take;
      out.push({ saleId: sale.id, lotId: q.lot.id, quantity: take, unitCostKop: q.lot.unitCostKop });
    }
  }
  return out;
}
