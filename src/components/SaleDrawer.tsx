"use client";
import { useEffect, useState } from "react";
import { formatDate } from "@/lib/dates";
import { formatPct, formatRub } from "@/lib/money";
import type { SaleDetail } from "@/lib/reports";
import Drawer from "./Drawer";
import { MarketplaceTag } from "./ui";

function Step({ n, title, total, children }: { n: number; title: string; total: string; children: React.ReactNode }) {
  return (
    <section className="px-6 py-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2.5 text-sm font-semibold">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{n}</span>
          {title}
        </h3>
        <span className="num whitespace-nowrap text-sm font-semibold">{total}</span>
      </div>
      {children}
    </section>
  );
}

export default function SaleDrawer({ saleId, onClose }: { saleId: number; onClose: () => void }) {
  const [d, setD] = useState<SaleDetail | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setD(null);
    setErr("");
    fetch(`/api/sales/${saleId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Не удалось загрузить расчёт продажи"))))
      .then(setD)
      .catch((e) => setErr(e.message));
  }, [saleId]);

  return (
    <Drawer title={`Расчёт продажи №${saleId}`} subtitle={d ? `${d.productName} · ${formatDate(d.soldOn)}` : undefined} onClose={onClose}>
      {err && <div role="alert" className="m-6 rounded-lg bg-neg-soft px-4 py-3 text-sm text-neg">{err}</div>}
      {!d && !err && <div className="p-6 text-sm text-muted">Загрузка…</div>}
      {d && (
        <div className="divide-y divide-line">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-canvas px-6 py-3 text-sm">
            <MarketplaceTag code={d.marketplaceCode} name={d.marketplaceName} />
            <span className="text-muted">{d.quantity} шт. × {formatRub(d.unitPriceKop)}</span>
          </div>

          <Step n={1} title="Выручка" total={formatRub(d.revenueKop)}>
            <p className="num text-sm text-muted">{d.quantity} шт. × {formatRub(d.unitPriceKop)} = {formatRub(d.revenueKop)}</p>
          </Step>

          <Step n={2} title="Себестоимость по FIFO" total={`− ${formatRub(d.cogsKop)}`}>
            <p className="mb-3 text-xs text-muted">FIFO: сначала списываются самые ранние партии. Цена берётся из партии, а не усредняется.</p>
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="tbl">
                <thead><tr><th>Партия</th><th className="num">Списано</th><th className="num">Цена</th><th className="num">Сумма</th></tr></thead>
                <tbody>
                  {d.allocations.map((a) => (
                    <tr key={a.lotId}>
                      <td><span className="font-medium">№{a.lotId}</span><span className="block text-xs text-muted">от {formatDate(a.receivedOn)}</span></td>
                      <td className="num">{a.quantity} шт.</td>
                      <td className="num">{formatRub(a.unitCostKop)}</td>
                      <td className="num font-medium">{formatRub(a.totalKop)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={3}>Итого себестоимость</td><td className="num">{formatRub(d.cogsKop)}</td></tr></tfoot>
              </table>
            </div>
          </Step>

          <Step n={3} title="Расходы маркетплейса" total={`− ${formatRub(d.expensesKop)}`}>
            <dl className="space-y-2 text-sm">
              {[["Комиссия", d.commissionKop], ["Логистика", d.logisticsKop], ["Реклама", d.advertisingKop]].map(([k, v]) => (
                <div key={k as string} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="num">{formatRub(v as number)}</dd></div>
              ))}
            </dl>
          </Step>

          <section className="bg-canvas px-6 py-5">
            <p className="num text-sm text-muted">{formatRub(d.revenueKop)} − {formatRub(d.cogsKop)} − {formatRub(d.expensesKop)}</p>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div>
                <div className="eyebrow">Прибыль по продаже</div>
                <div className={`num text-2xl font-semibold ${d.profitKop < 0 ? "text-neg" : "text-pos"}`}>{formatRub(d.profitKop)}</div>
              </div>
              <div className="text-right">
                <div className="eyebrow">Маржинальность</div>
                <div className="num text-lg font-semibold">{formatPct(d.marginPct, 2)}</div>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted">До налогов и общехозяйственных расходов.</p>
          </section>
        </div>
      )}
    </Drawer>
  );
}
