/** Money is stored as integer kopecks. Conversions live here only. */

export function rubToKop(input: string | number): number {
  const s = String(input).trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    throw new Error("Сумма должна быть неотрицательным числом не более чем с двумя знаками после запятой");
  }
  const [r, k = ""] = s.split(".");
  const kop = Number(r) * 100 + Number(k.padEnd(2, "0"));
  if (!Number.isSafeInteger(kop)) throw new Error("Слишком большая сумма");
  return kop;
}

const nf0 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatRub(kop: number, withSign = false): string {
  const neg = kop < 0;
  const abs = Math.abs(kop);
  const body = abs % 100 === 0 ? nf0.format(abs / 100) : nf2.format(abs / 100);
  const sign = neg ? "−" : withSign && kop > 0 ? "+" : "";
  return `${sign}${body} ₽`;
}

/** margin in percent, or null when revenue is zero (undefined, never silently 0). */
export function marginPct(profitKop: number, revenueKop: number): number | null {
  if (revenueKop === 0) return null;
  return (profitKop / revenueKop) * 100;
}

export function formatPct(v: number | null, digits = 1): string {
  if (v === null) return "—";
  return `${v.toFixed(digits).replace(".", ",")} %`;
}
