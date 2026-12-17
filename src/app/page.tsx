import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { getDb } from "@/lib/db";
import { overview } from "@/lib/reports";
import { formatDate } from "@/lib/dates";
import { formatPct, formatRub } from "@/lib/money";
import { rangeFrom, type SP } from "@/lib/page";
import { Empty, MarginBadge, PageHeader, Profit, Stat } from "@/components/ui";
import DateFilter from "@/components/DateFilter";
import { ExpenseBreakdown, MarketplaceCompare, Waterfall } from "@/components/Charts";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: SP }) {
  const { from, to } = await rangeFrom(searchParams);
  const o = overview(getDb(), from, to);
  const t = o.totals;
  const qs = `?from=${from}&to=${to}`;
  return (
    <>
      <PageHeader title="Обзор" subtitle={<>Показатели за период <b className="font-medium text-ink">{formatDate(from)} — {formatDate(to)}</b>. Остатки — на {formatDate(to)}.</>}>
        <DateFilter from={from} to={to} />
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-12">
        <section className="card flex flex-col justify-between border-accent/20 bg-accent-soft/60 px-6 py-5 xl:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="eyebrow !text-accent">Прибыль за период</span>
              <MarginBadge v={t.marginPct} />
            </div>
            <div className={`num mt-3 text-4xl font-semibold tracking-tight ${t.profitKop < 0 ? "text-neg" : "text-pos"}`}>{formatRub(t.profitKop)}</div>
            <div className="mt-1 text-sm text-muted">Маржинальность {formatPct(t.marginPct, 2)} от выручки</div>
          </div>
          <div className="num mt-5 border-t border-accent/15 pt-3 text-xs leading-relaxed text-muted">
            {formatRub(t.revenueKop)} выручка − {formatRub(t.cogsKop)} себестоимость − {formatRub(t.expensesKop)} расходы маркетплейсов. До налогов и общехозяйственных расходов.
          </div>
        </section>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-7">
          <Stat label="Выручка" value={formatRub(t.revenueKop)} hint={`продано ${t.soldQty} шт.`} />
          <Stat label="Себестоимость (FIFO)" value={formatRub(t.cogsKop)} hint="по ценам списанных партий" />
          <Stat label="Расходы маркетплейсов" value={formatRub(t.expensesKop)} hint="комиссия, логистика, реклама" />
          <Stat label={`Остатки на ${formatDate(to)}`} value={formatRub(o.inventoryValueKop)} hint={`${o.inventoryUnits} шт. по ценам закупки`} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <section className="card xl:col-span-7">
          <div className="card-h"><h2 className="card-t">От выручки к прибыли</h2><span className="card-s">доля — от выручки</span></div>
          <Waterfall t={t} />
        </section>
        <section className="card xl:col-span-5">
          <div className="card-h"><h2 className="card-t">Расходы маркетплейсов</h2></div>
          <ExpenseBreakdown t={t} />
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <section className="card xl:col-span-5">
          <div className="card-h"><h2 className="card-t">Маркетплейсы</h2><span className="card-s">эффективность каналов</span></div>
          <MarketplaceCompare rows={o.byMarketplace} />
        </section>
        <section className="card xl:col-span-7">
          <div className="card-h">
            <h2 className="card-t">Товары</h2>
            <Link href={`/products${qs}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              Детализация по продажам <ArrowRight size={13} />
            </Link>
          </div>
          {o.byProduct.length === 0 ? <Empty>Нет товаров.</Empty> : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Товар</th><th className="num">Выручка</th><th className="num">Себестоимость</th>
                    <th className="num">Расходы</th><th className="num">Прибыль</th><th className="num">Маржинальность</th>
                  </tr>
                </thead>
                <tbody>
                  {o.byProduct.map((p) => (
                    <tr key={p.key}>
                      <td className="whitespace-nowrap font-medium">{p.name}</td>
                      <td className="num">{formatRub(p.revenueKop)}</td>
                      <td className="num">{formatRub(p.cogsKop)}</td>
                      <td className="num">{formatRub(p.expensesKop)}</td>
                      <td className="num"><Profit kop={p.profitKop} /></td>
                      <td className="num"><MarginBadge v={p.marginPct} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Итого</td><td className="num">{formatRub(t.revenueKop)}</td><td className="num">{formatRub(t.cogsKop)}</td>
                    <td className="num">{formatRub(t.expensesKop)}</td><td className="num"><Profit kop={t.profitKop} strong /></td>
                    <td className="num"><MarginBadge v={t.marginPct} /></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      </div>

      <details className="card mt-4 px-5 py-3.5 text-sm">
        <summary className="flex cursor-pointer items-center gap-2 font-medium text-ink"><Info size={15} className="text-muted" />Как считаются показатели</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
          <li><b className="font-medium text-ink">FIFO</b> — при продаже сначала списываются самые ранние партии закупки; себестоимость берётся по цене каждой партии.</li>
          <li><b className="font-medium text-ink">Прибыль</b> = выручка − себестоимость − расходы маркетплейсов (комиссия, логистика, реклама). Налоги и общехозяйственные расходы не учитываются.</li>
          <li><b className="font-medium text-ink">Маржинальность</b> = прибыль / выручка.</li>
          <li>Выручка, себестоимость и расходы — за выбранный период; <b className="font-medium text-ink">остатки</b> — на конец периода и по всей истории. FIFO всегда считается по полной истории.</li>
          <li>Остатки общие для всех маркетплейсов.</li>
        </ul>
      </details>
    </>
  );
}
