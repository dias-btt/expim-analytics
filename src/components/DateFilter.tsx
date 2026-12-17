"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { DEFAULT_FROM, DEFAULT_TO } from "@/lib/dates";

export default function DateFilter({ from, to, label = "Период" }: { from: string; to: string; label?: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();

  function go(f: string, t: string) {
    const p = new URLSearchParams(sp.toString());
    p.set("from", f);
    p.set("to", t);
    router.push(`${path}?${p}`);
  }
  const isDec = from === DEFAULT_FROM && to === DEFAULT_TO;
  const isYear = from === "2026-01-01" && to === "2026-12-31";
  const seg = (on: boolean) =>
    `h-8 rounded-md px-3 text-xs font-medium transition-colors ${on ? "bg-white text-ink shadow-card" : "text-muted hover:text-ink"}`;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <div className="flex items-center gap-1.5 rounded-lg border border-line bg-white p-1 shadow-card">
        <input aria-label="Начало периода" type="date" value={from} max={to}
          onChange={(e) => e.target.value && go(e.target.value, to)}
          className="h-8 rounded-md border-0 bg-transparent px-2 text-sm text-ink outline-none hover:bg-canvas focus:bg-canvas" />
        <span className="text-muted">–</span>
        <input aria-label="Конец периода" type="date" value={to} min={from}
          onChange={(e) => e.target.value && go(from, e.target.value)}
          className="h-8 rounded-md border-0 bg-transparent px-2 text-sm text-ink outline-none hover:bg-canvas focus:bg-canvas" />
      </div>
      <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-1">
        <button className={seg(isDec)} onClick={() => go(DEFAULT_FROM, DEFAULT_TO)}>Декабрь 2026</button>
        <button className={seg(isYear)} onClick={() => go("2026-01-01", "2026-12-31")}>2026 год</button>
      </div>
    </div>
  );
}
