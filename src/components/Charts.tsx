import { formatPct, formatRub } from "@/lib/money";
import type { GroupRow, Metrics } from "@/lib/reports";

/** Revenue → profit bridge. Handles zero revenue and negative profit by scaling to the real min/max. */
export function Waterfall({ t }: { t: Metrics }) {
  const steps = [
    { label: "Выручка", value: t.revenueKop, kind: "total" as const },
    { label: "Себестоимость (FIFO)", value: -t.cogsKop, kind: "neg" as const },
    { label: "Комиссия", value: -t.commissionKop, kind: "neg" as const },
    { label: "Логистика", value: -t.logisticsKop, kind: "neg" as const },
    { label: "Реклама", value: -t.advertisingKop, kind: "neg" as const },
    { label: "Прибыль", value: t.profitKop, kind: "result" as const },
  ];
  let running = 0;
  const bars = steps.map((s) => {
    let a: number, b: number;
    if (s.kind === "neg") { a = running + s.value; b = running; running = a; }
    else { a = Math.min(0, s.value); b = Math.max(0, s.value); running = s.value; }
    return { ...s, lo: Math.min(a, b), hi: Math.max(a, b) };
  });
  const min = Math.min(0, ...bars.map((x) => x.lo));
  const max = Math.max(1, ...bars.map((x) => x.hi));
  const range = max - min;
  const zeroAt = ((0 - min) / range) * 100;

  if (t.revenueKop === 0 && t.cogsKop === 0 && t.expensesKop === 0) {
    return <div className="px-5 py-10 text-center text-sm text-muted">Нет продаж в выбранном периоде.</div>;
  }
  return (
    <ul className="space-y-3 px-5 py-5">
      {bars.map((s) => {
        const left = ((s.lo - min) / range) * 100;
        const width = Math.max(((s.hi - s.lo) / range) * 100, s.value !== 0 ? 0.8 : 0);
        const color =
          s.kind === "total" ? "bg-accent" : s.kind === "neg" ? "bg-slate-300" : s.value >= 0 ? "bg-pos" : "bg-neg";
        const share = t.revenueKop ? (Math.abs(s.value) / t.revenueKop) * 100 : null;
        return (
          <li key={s.label} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[160px_1fr_auto]">
            <span className={`text-sm ${s.kind === "neg" ? "text-muted" : "font-medium text-ink"}`}>{s.label}</span>
            <span className="num text-right text-sm font-medium sm:order-3 sm:min-w-[110px]">
              {formatRub(s.value, false)}
              {share !== null && s.kind !== "total" && <span className="ml-1.5 text-xs font-normal text-muted">{formatPct(share, 0)}</span>}
            </span>
            <div className="relative col-span-2 h-3 rounded bg-slate-100 sm:order-2 sm:col-span-1" aria-hidden>
              <div className={`absolute top-0 h-3 rounded-sm ${color}`} style={{ left: `${left}%`, width: `${width}%` }} />
              {min < 0 && <div className="absolute -top-1 h-5 w-px bg-slate-400" style={{ left: `${zeroAt}%` }} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ExpenseBreakdown({ t }: { t: Metrics }) {
  const rows = [
    { label: "Комиссия", v: t.commissionKop, c: "bg-accent" },
    { label: "Логистика", v: t.logisticsKop, c: "bg-sky-500" },
    { label: "Реклама", v: t.advertisingKop, c: "bg-slate-400" },
  ];
  return (
    <div className="px-5 py-5">
      <div className="flex h-3 overflow-hidden rounded bg-slate-100" aria-hidden>
        {t.expensesKop > 0 && rows.map((r) => <div key={r.label} className={r.c} style={{ width: `${(r.v / t.expensesKop) * 100}%` }} />)}
      </div>
      <ul className="mt-5 space-y-3.5">
        {rows.map((r) => {
          const share = t.expensesKop ? (r.v / t.expensesKop) * 100 : 0;
          return (
            <li key={r.label} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-sm ${r.c}`} />{r.label}</span>
              <span className="num whitespace-nowrap">
                <span className="font-medium">{formatRub(r.v)}</span>
                <span className="ml-2 inline-block w-10 text-right text-xs text-muted">{formatPct(share, 0)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3.5 text-sm">
        <span className="font-semibold">Расходы маркетплейсов</span>
        <span className="num font-semibold">{formatRub(t.expensesKop)}</span>
      </div>
      <p className="mt-2 text-xs text-muted">
        {t.revenueKop ? `${formatPct((t.expensesKop / t.revenueKop) * 100)} от выручки` : "Выручка за период нулевая"}
      </p>
    </div>
  );
}

/** One self-contained block per marketplace: no inline text strings, all metrics in their own cells. */
export function MarketplaceCompare({ rows }: { rows: GroupRow[] }) {
  return (
    <div className="divide-y divide-line">
      {rows.map((r) => {
        const dot = r.key === "ozon" ? "bg-ozon" : "bg-wb";
        const base = Math.max(r.revenueKop, 1);
        const pct = (v: number) => `${Math.max(0, Math.min(100, (v / base) * 100))}%`;
        return (
          <section key={r.key} className="px-5 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><span className={`h-2.5 w-2.5 rounded-full ${dot}`} />{r.name}</h3>
            <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-x-3 gap-y-2.5">
              <div className="min-w-0"><dt className="eyebrow">Выручка</dt><dd className="num mt-0.5 text-sm font-semibold">{formatRub(r.revenueKop)}</dd></div>
              <div className="min-w-0"><dt className="eyebrow">Прибыль</dt><dd className={`num mt-0.5 text-sm font-semibold ${r.profitKop < 0 ? "text-neg" : "text-pos"}`}>{formatRub(r.profitKop)}</dd></div>
              <div className="min-w-0"><dt className="eyebrow">Маржинальность</dt><dd className="num mt-0.5 text-sm font-semibold">{formatPct(r.marginPct)}</dd></div>
            </dl>
            <div className="mt-3.5 flex h-2.5 overflow-hidden rounded bg-slate-100" role="img"
              aria-label={`Структура выручки ${r.name}: себестоимость, расходы, прибыль`}>
              <div className="bg-slate-300" style={{ width: pct(r.cogsKop) }} />
              <div className="bg-slate-400" style={{ width: pct(r.expensesKop) }} />
              <div className="bg-pos" style={{ width: pct(r.profitKop) }} />
            </div>
          </section>
        );
      })}
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-5 py-3 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-slate-300" />Себестоимость</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-slate-400" />Расходы</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-pos" />Прибыль</span>
        <span className="w-full">Полоса = 100 % выручки маркетплейса.</span>
      </div>
    </div>
  );
}
