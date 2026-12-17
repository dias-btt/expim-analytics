import { formatPct, formatRub } from "@/lib/money";

export function Money({ kop, sign }: { kop: number; sign?: boolean }) {
  return <span className="num whitespace-nowrap">{formatRub(kop, sign)}</span>;
}

export function Profit({ kop, strong }: { kop: number; strong?: boolean }) {
  return (
    <span className={`num whitespace-nowrap ${strong ? "font-semibold" : "font-medium"} ${kop < 0 ? "text-neg" : "text-pos"}`}>
      {formatRub(kop)}
    </span>
  );
}

/** Margin always shows the number (and sign of health through the bar/text), never colour alone. */
export function MarginBadge({ v }: { v: number | null }) {
  if (v === null) return <span className="num text-muted">—</span>;
  const tone = v < 0 ? "bg-neg-soft text-neg" : v < 15 ? "bg-amber-50 text-amber-800" : "bg-pos-soft text-pos";
  return <span className={`chip num whitespace-nowrap ${tone}`}>{formatPct(v)}</span>;
}

export function Pct({ v }: { v: number | null }) {
  return <span className="num whitespace-nowrap">{formatPct(v)}</span>;
}

export function MarketplaceTag({ code, name }: { code: string; name: string }) {
  const c = code === "ozon" ? "bg-ozon" : code === "wb" ? "bg-wb" : "bg-slate-400";
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
      <span className={`h-2 w-2 rounded-full ${c}`} />
      {name}
    </span>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "pos" | "neg" }) {
  return (
    <div className="card px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="eyebrow">{label}</div>
      <div className={`num mt-1.5 text-xl font-semibold tracking-tight sm:text-2xl ${tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : "text-ink"}`}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-5 py-10 text-center text-sm text-muted">{children}</div>;
}
