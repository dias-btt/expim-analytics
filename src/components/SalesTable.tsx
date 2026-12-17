"use client";
import { useState } from "react";
import { formatDate } from "@/lib/dates";
import { formatRub, marginPct } from "@/lib/money";
import type { SaleRow } from "@/lib/reports";
import { Empty, MarginBadge, MarketplaceTag, Profit } from "./ui";
import SaleDrawer from "./SaleDrawer";

export default function SalesTable({ rows, compact }: { rows: SaleRow[]; compact?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  if (rows.length === 0) return <Empty>Продаж пока нет.</Empty>;
  const sum = (f: (r: SaleRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const rev = sum((r) => r.revenueKop), profit = sum((r) => r.profitKop);
  return (
    <>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>№</th><th>Дата</th><th>Маркетплейс</th>{!compact && <th>Товар</th>}
              <th className="num">Кол-во</th><th className="num">Цена</th><th className="num">Выручка</th>
              <th className="num">Себестоимость</th><th className="num">Расходы</th><th className="num">Прибыль</th><th className="num">Маржинальность</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="row-link" onClick={() => setOpen(s.id)}>
                <td>
                  <button className="rounded font-medium text-accent underline-offset-2 hover:underline" aria-label={`Открыть расчёт продажи №${s.id}`}
                    onClick={(e) => { e.stopPropagation(); setOpen(s.id); }}>№{s.id}</button>
                </td>
                <td className="whitespace-nowrap">{formatDate(s.soldOn)}</td>
                <td><MarketplaceTag code={s.marketplaceCode} name={s.marketplaceName} /></td>
                {!compact && <td className="whitespace-nowrap">{s.productName}</td>}
                <td className="num">{s.quantity}</td>
                <td className="num">{formatRub(s.unitPriceKop)}</td>
                <td className="num">{formatRub(s.revenueKop)}</td>
                <td className="num">{formatRub(s.cogsKop)}</td>
                <td className="num">{formatRub(s.expensesKop)}</td>
                <td className="num"><Profit kop={s.profitKop} /></td>
                <td className="num"><MarginBadge v={s.marginPct} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={compact ? 3 : 4}>Итого</td>
              <td className="num">{sum((r) => r.quantity)}</td><td></td>
              <td className="num">{formatRub(rev)}</td><td className="num">{formatRub(sum((r) => r.cogsKop))}</td>
              <td className="num">{formatRub(sum((r) => r.expensesKop))}</td><td className="num"><Profit kop={profit} strong /></td>
              <td className="num"><MarginBadge v={marginPct(profit, rev)} /></td>
            </tr>
          </tfoot>
        </table>
      </div>
      {open !== null && <SaleDrawer saleId={open} onClose={() => setOpen(null)} />}
    </>
  );
}
