import { getDb } from "@/lib/db";
import { listSales, overview, type ProductAnalytics, type SaleRow } from "@/lib/reports";
import { formatDate } from "@/lib/dates";
import { rangeFrom, type SP } from "@/lib/page";
import { PageHeader } from "@/components/ui";
import DateFilter from "@/components/DateFilter";
import ProductsTable from "@/components/ProductsTable";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: SP }) {
  const { from, to } = await rangeFrom(searchParams);
  const db = getDb();
  const o = overview(db, from, to);
  const sales: Record<string, SaleRow[]> = {};
  for (const p of o.byProduct) sales[p.key] = listSales(db, from, to, p.key);
  const total: ProductAnalytics = {
    ...o.totals, key: "all", name: "Итого",
    purchasedQty: o.purchasedQty, remainingUnits: o.inventoryUnits, remainingValueKop: o.inventoryValueKop,
  };
  return (
    <>
      <PageHeader title="Товары и аналитика"
        subtitle={<>Оборот за период {formatDate(from)} — {formatDate(to)}. Остаток — срез на {formatDate(to)}.</>}>
        <DateFilter from={from} to={to} />
      </PageHeader>
      <section className="card">
        <ProductsTable rows={o.byProduct} sales={sales} total={total} />
      </section>
      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-muted">
        «Закуплено» — поступления за период. «Остаток» — срез на конец периода с учётом всей истории до этой даты. Нажмите на товар, чтобы раскрыть его продажи, а на продажу — чтобы увидеть расчёт.
      </p>
    </>
  );
}
