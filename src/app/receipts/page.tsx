import { getDb } from "@/lib/db";
import { listProducts, listReceipts } from "@/lib/reports";
import { formatDate } from "@/lib/dates";
import { formatRub } from "@/lib/money";
import { Empty, PageHeader } from "@/components/ui";
import { AddReceipt } from "@/components/forms";

export const dynamic = "force-dynamic";

export default function Page() {
  const db = getDb();
  const rows = listReceipts(db);
  const products = listProducts(db).map((p) => ({ value: p.id, label: p.name }));
  const totalQty = rows.reduce((s, r) => s + r.quantity, 0);
  const totalSum = rows.reduce((s, r) => s + r.totalKop, 0);
  return (
    <>
      <PageHeader title="Поступления" subtitle="Партии закупки — слои FIFO: продажи списывают самые ранние партии первыми. Показаны все поступления.">
        <AddReceipt products={products} />
      </PageHeader>
      <section className="card">
        <div className="card-h"><h2 className="card-t">Журнал поступлений</h2><span className="card-s">{rows.length} партий</span></div>
        {rows.length === 0 ? <Empty>Поступлений пока нет.</Empty> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Партия</th><th>Дата</th><th>Товар</th><th className="num">Количество</th><th className="num">Цена за единицу</th><th className="num">Сумма закупки</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium">№{r.id}</td><td className="whitespace-nowrap">{formatDate(r.receivedOn)}</td><td className="whitespace-nowrap">{r.productName}</td>
                    <td className="num">{r.quantity} шт.</td><td className="num">{formatRub(r.unitCostKop)}</td><td className="num font-medium">{formatRub(r.totalKop)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={3}>Итого</td><td className="num">{totalQty} шт.</td><td></td><td className="num">{formatRub(totalSum)}</td></tr></tfoot>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
