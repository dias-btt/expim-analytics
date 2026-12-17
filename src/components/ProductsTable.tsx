"use client";
import { Fragment, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { ProductAnalytics, SaleRow } from "@/lib/reports";
import { formatRub } from "@/lib/money";
import { MarginBadge, Profit } from "./ui";
import SalesTable from "./SalesTable";

export default function ProductsTable({ rows, sales, total }: { rows: ProductAnalytics[]; sales: Record<string, SaleRow[]>; total: ProductAnalytics }) {
  const [open, setOpen] = useState<string | null>(null);
  const maxProfit = Math.max(...rows.map((r) => Math.abs(r.profitKop)), 1);
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th className="w-8"></th><th>Товар</th>
            <th className="num">Куплено,<br />шт.</th><th className="num">Продано,<br />шт.</th>
            <th className="num">Выручка</th><th className="num">Себестоимость</th><th className="num">Расходы<br />маркетплейсов</th>
            <th className="num">Прибыль</th><th className="num">Маржинальность</th>
            <th className="num">Остаток,<br />шт.</th><th className="num">Стоимость<br />остатка</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const isOpen = open === p.key;
            return (
              <Fragment key={p.key}>
                <tr className="row-link" onClick={() => setOpen(isOpen ? null : p.key)}>
                  <td>
                    <button aria-expanded={isOpen} aria-label={`${isOpen ? "Свернуть" : "Показать"} продажи: ${p.name}`}
                      onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : p.key); }} className="block rounded text-muted">
                      <ChevronRight size={16} className={`transition-transform ${isOpen ? "rotate-90" : ""}`} />
                    </button>
                  </td>
                  <td className="whitespace-nowrap font-medium">{p.name}</td>
                  <td className="num">{p.purchasedQty}</td>
                  <td className="num">{p.soldQty}</td>
                  <td className="num">{formatRub(p.revenueKop)}</td>
                  <td className="num">{formatRub(p.cogsKop)}</td>
                  <td className="num">{formatRub(p.expensesKop)}</td>
                  <td className="num">
                    <Profit kop={p.profitKop} />
                    <div className="ml-auto mt-1 h-1 w-14 rounded bg-slate-100"><div className={`h-1 rounded ${p.profitKop < 0 ? "bg-neg" : "bg-pos"}`} style={{ width: `${(Math.abs(p.profitKop) / maxProfit) * 100}%` }} /></div>
                  </td>
                  <td className="num"><MarginBadge v={p.marginPct} /></td>
                  <td className="num">{p.remainingUnits}</td>
                  <td className="num">{formatRub(p.remainingValueKop)}</td>
                </tr>
                {isOpen && (
                  <tr>
                    <td></td>
                    <td colSpan={10} className="!bg-canvas !p-0">
                      <div className="px-4 py-4">
                        <div className="mb-2 text-xs font-medium text-muted">Продажи товара за период · нажмите на строку, чтобы увидеть расчёт</div>
                        <div className="overflow-hidden rounded-lg border border-line bg-white"><SalesTable rows={sales[p.key] ?? []} compact /></div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td></td><td>Итого</td>
            <td className="num">{total.purchasedQty}</td><td className="num">{total.soldQty}</td>
            <td className="num">{formatRub(total.revenueKop)}</td><td className="num">{formatRub(total.cogsKop)}</td>
            <td className="num">{formatRub(total.expensesKop)}</td><td className="num"><Profit kop={total.profitKop} strong /></td>
            <td className="num"><MarginBadge v={total.marginPct} /></td>
            <td className="num">{total.remainingUnits}</td><td className="num">{formatRub(total.remainingValueKop)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
