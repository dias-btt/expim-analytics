import { getDb } from "@/lib/db";
import { listMarketplaces, listProducts, listSales } from "@/lib/reports";
import { PageHeader } from "@/components/ui";
import { AddSale } from "@/components/forms";
import SalesTable from "@/components/SalesTable";

export const dynamic = "force-dynamic";

export default function Page() {
  const db = getDb();
  const rows = listSales(db);
  const products = listProducts(db).map((p) => ({ value: p.id, label: p.name }));
  const mps = listMarketplaces(db).map((m) => ({ value: String(m.id), label: m.name }));
  return (
    <>
      <PageHeader title="Продажи" subtitle="Журнал всех продаж. Нажмите на строку, чтобы увидеть, из каких партий списан товар и как получилась прибыль.">
        <AddSale products={products} marketplaces={mps} />
      </PageHeader>
      <section className="card">
        <div className="card-h"><h2 className="card-t">Журнал продаж</h2><span className="card-s">{rows.length} продаж · прибыль до налогов и общих расходов</span></div>
        <SalesTable rows={rows} />
      </section>
    </>
  );
}
