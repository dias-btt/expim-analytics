export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Assumption: the supplied test data (dd.mm) belongs to 2026. */
export const DEFAULT_FROM = "2026-12-01";
export const DEFAULT_TO = "2026-12-31";

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

export function resolveRange(from?: string | null, to?: string | null) {
  const f = from && isValidIsoDate(from) ? from : DEFAULT_FROM;
  const t = to && isValidIsoDate(to) ? to : DEFAULT_TO;
  return f <= t ? { from: f, to: t } : { from: t, to: f };
}
