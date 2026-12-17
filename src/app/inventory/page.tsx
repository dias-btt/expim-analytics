import { getDb } from "@/lib/db";
import { inventoryLots, stockByProduct } from "@/lib/reports";
import { formatDate } from "@/lib/dates";
import { formatRub } from "@/lib/money";
import { rangeFrom, type SP } from "@/lib/page";
import { Empty, PageHeader, Stat } from "@/components/ui";
import DateFilter from "@/components/DateFilter";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: SP }) {
  const { from, to } = await rangeFrom(searchParams);
  const db = getDb();
  const stock = stockByProduct(db, to);
  const lots = inventoryLots(db, to);
  const units = stock.reduce((s, r) => s + r.units, 0);
  const value = stock.reduce((s, r) => s + r.valueKop, 0);
  return (
    <>
      <PageHeader title="Остатки" subtitle={<>Состояние склада <b className="font-medium text-ink">на {formatDate(to)}</b> — конец выбранного периода. Учитываются все поступления и продажи до этой даты. Остатки общие для всех маркетплейсов.</>}>
        <DateFilter from={from} to={to} label="Период (остатки на конец)" />
      </PageHeader>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:max-w-2xl">
        <Stat label={`Остаток на ${formatDate(to)}`} value={`${units} шт.`} hint="все товары" />
        <Stat label="Стоимость остатка" value={formatRub(value)} hint="по ценам закупки партий" />
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <section className="card xl:col-span-5">
          <div className="card-h"><h2 className="card-t">По товарам</h2><span className="card-s">на {formatDate(to)}</span></div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Товар</th><th className="num">Остаток</th><th className="num">Стоимость</th></tr></thead>
              <tbody>
                {stock.map((s) => (
                  <tr key={s.productId}><td className="font-medium">{s.productName}</td><td className="num">{s.units} шт.</td><td className="num">{formatRub(s.valueKop)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td>Итого</td><td className="num">{units} шт.</td><td className="num">{formatRub(value)}</td></tr></tfoot>
            </table>
          </div>
        </section>

        <section className="card xl:col-span-7">
          <div className="card-h"><h2 className="card-t">Партии закупки</h2><span className="card-s">остаток в каждой партии на {formatDate(to)}</span></div>
          {lots.length === 0 ? <Empty>На выбранную дату партий нет.</Empty> : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr><th>Партия</th><th>Товар</th><th>Поступила</th><th className="num">Закуплено</th><th className="num">Остаток</th><th className="num">Цена закупки</th><th className="num">Стоимость остатка</th></tr>
                </thead>
                <tbody>
                  {lots.map((l) => (
                    <tr key={l.lotId} className={l.remaining === 0 ? "text-muted" : ""}>
                      <td className="font-medium">№{l.lotId}</td>
                      <td className="whitespace-nowrap">{l.productName}</td>
                      <td className="whitespace-nowrap">{formatDate(l.receivedOn)}</td>
                      <td className="num">{l.quantity} шт.</td>
                      <td className="num">
                        <span className="font-medium">{l.remaining} шт.</span>
                        <div className="ml-auto mt-1 h-1 w-16 rounded bg-slate-100"><div className="h-1 rounded bg-accent" style={{ width: `${(l.remaining / l.quantity) * 100}%` }} /></div>
                      </td>
                      <td className="num">{formatRub(l.unitCostKop)}</td>
                      <td className="num">{formatRub(l.remainingValueKop)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
