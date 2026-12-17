"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Plus, TriangleAlert } from "lucide-react";
import Drawer from "./Drawer";
import { formatRub, rubToKop } from "@/lib/money";

type Opt = { value: string; label: string };
const DEFAULT_DATE = "2026-12-08";

function useSubmit(url: string, onDone: (msg: string) => void, doneMsg: string) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return; // no accidental duplicate submission
    lock.current = true;
    setBusy(true); setError(""); setField("");
    try {
      const body = Object.fromEntries(new FormData(e.currentTarget));
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) { setError(j.error ?? "Не удалось сохранить"); setField(j.field ?? ""); return; }
      router.refresh();
      onDone(doneMsg);
    } catch {
      setError("Сервер недоступен. Повторите попытку.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { error, field, busy, submit };
}

function Field({ label, name, children }: { label: string; name: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      {children}
    </div>
  );
}

function Adorned({ suffix, children }: { suffix: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      {children}
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">{suffix}</span>
    </div>
  );
}

function Select({ name, options, placeholder, invalid }: { name: string; options: Opt[]; placeholder: string; invalid: boolean }) {
  return (
    <select id={name} name={name} className="input" defaultValue="" aria-invalid={invalid}>
      <option value="" disabled>{placeholder}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function ErrorBox({ error }: { error: string }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex gap-2.5 rounded-lg border border-neg/20 bg-neg-soft px-4 py-3 text-sm text-neg">
      <TriangleAlert size={16} className="mt-0.5 shrink-0" />
      <span>{error}</span>
    </div>
  );
}

function Footer({ busy, label, onCancel }: { busy: boolean; label: string; onCancel: () => void }) {
  return (
    <div className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-white px-6 py-4">
      <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>Отмена</button>
      <button type="submit" className="btn" disabled={busy}>
        {busy && <Loader2 size={15} className="animate-spin" />}
        {busy ? "Сохранение…" : label}
      </button>
    </div>
  );
}

function Toast({ msg, onHide }: { msg: string; onHide: () => void }) {
  useEffect(() => { const t = setTimeout(onHide, 5000); return () => clearTimeout(t); }, [msg, onHide]);
  return (
    <div role="status" className="fixed bottom-5 right-5 z-[60] flex items-center gap-2.5 rounded-lg bg-ink px-4 py-3 text-sm text-white shadow-pop">
      <CheckCircle2 size={16} className="text-emerald-400" />{msg}
    </div>
  );
}

function useDrawerState() {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState("");
  const close = useCallback(() => setOpen(false), []);
  const hide = useCallback(() => setToast(""), []);
  return { open, setOpen, close, toast, setToast, hide };
}

export function AddReceipt({ products }: { products: Opt[] }) {
  const s = useDrawerState();
  return (
    <>
      <button className="btn" onClick={() => s.setOpen(true)}><Plus size={16} />Добавить поступление</button>
      {s.open && <ReceiptDrawer products={products} onClose={s.close} onDone={(m) => { s.close(); s.setToast(m); }} />}
      {s.toast && <Toast msg={s.toast} onHide={s.hide} />}
    </>
  );
}

function ReceiptDrawer({ products, onClose, onDone }: { products: Opt[]; onClose: () => void; onDone: (m: string) => void }) {
  const { error, field, busy, submit } = useSubmit("/api/receipts", onDone, "Поступление добавлено. FIFO и отчёты пересчитаны.");
  return (
    <Drawer title="Новое поступление" subtitle="Создаёт партию закупки — новый слой FIFO." onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex min-h-full flex-col">
        <div className="flex-1 space-y-5 px-6 py-5">
          <ErrorBox error={error} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Дата поступления" name="receivedOn">
              <input id="receivedOn" name="receivedOn" type="date" className="input" defaultValue={DEFAULT_DATE} aria-invalid={field === "receivedOn"} data-autofocus />
            </Field>
            <Field label="Товар" name="productId">
              <Select name="productId" options={products} placeholder="Выберите товар" invalid={field === "productId"} />
            </Field>
            <Field label="Количество" name="quantity">
              <Adorned suffix="шт."><input id="quantity" name="quantity" inputMode="numeric" autoComplete="off" className="input pr-10" placeholder="0" aria-invalid={field === "quantity"} /></Adorned>
            </Field>
            <Field label="Закупочная цена за единицу" name="unitCost">
              <Adorned suffix="₽"><input id="unitCost" name="unitCost" inputMode="decimal" autoComplete="off" className="input pr-8" placeholder="0,00" aria-invalid={field === "unitCost"} /></Adorned>
            </Field>
          </div>
          <p className="text-xs text-muted">Поступление, добавленное задним числом, учитывается во всех более поздних продажах.</p>
        </div>
        <Footer busy={busy} label="Добавить поступление" onCancel={onClose} />
      </form>
    </Drawer>
  );
}

export function AddSale({ products, marketplaces }: { products: Opt[]; marketplaces: Opt[] }) {
  const s = useDrawerState();
  return (
    <>
      <button className="btn" onClick={() => s.setOpen(true)}><Plus size={16} />Добавить продажу</button>
      {s.open && <SaleDrawerForm products={products} marketplaces={marketplaces} onClose={s.close} onDone={(m) => { s.close(); s.setToast(m); }} />}
      {s.toast && <Toast msg={s.toast} onHide={s.hide} />}
    </>
  );
}

function SaleDrawerForm({ products, marketplaces, onClose, onDone }: { products: Opt[]; marketplaces: Opt[]; onClose: () => void; onDone: (m: string) => void }) {
  const { error, field, busy, submit } = useSubmit("/api/sales", onDone, "Продажа добавлена. FIFO и отчёты пересчитаны.");
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  let preview: string | null = null;
  try {
    const q = Number(qty), p = rubToKop(price);
    if (Number.isInteger(q) && q > 0 && price.trim()) preview = formatRub(q * p);
  } catch { /* invalid input: preview hidden, server validates */ }
  const money = (id: string) => (
    <Adorned suffix="₽"><input id={id} name={id} inputMode="decimal" autoComplete="off" className="input pr-8" placeholder="0" defaultValue="0" aria-invalid={field === id} /></Adorned>
  );
  return (
    <Drawer title="Новая продажа" subtitle="Укажите продажу и расходы маркетплейса по ней." onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex min-h-full flex-col">
        <div className="flex-1 space-y-6 px-6 py-5">
          <ErrorBox error={error} />
          <div className="space-y-4">
            <h3 className="text-sm font-semibold">Продажа</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Дата продажи" name="soldOn">
                <input id="soldOn" name="soldOn" type="date" className="input" defaultValue={DEFAULT_DATE} aria-invalid={field === "soldOn"} data-autofocus />
              </Field>
              <Field label="Маркетплейс" name="marketplaceId">
                <Select name="marketplaceId" options={marketplaces} placeholder="Выберите" invalid={field === "marketplaceId"} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Товар" name="productId">
                  <Select name="productId" options={products} placeholder="Выберите товар" invalid={field === "productId"} />
                </Field>
              </div>
              <Field label="Количество" name="quantity">
                <Adorned suffix="шт."><input id="quantity" name="quantity" inputMode="numeric" autoComplete="off" className="input pr-10" placeholder="0" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={field === "quantity"} /></Adorned>
              </Field>
              <Field label="Цена продажи за единицу" name="unitPrice">
                <Adorned suffix="₽"><input id="unitPrice" name="unitPrice" inputMode="decimal" autoComplete="off" className="input pr-8" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={field === "unitPrice"} /></Adorned>
              </Field>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-canvas px-4 py-2.5 text-sm">
              <span className="text-muted">Выручка по продаже</span>
              <span className="num font-semibold">{preview ?? "—"}</span>
            </div>
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <h3 className="text-sm font-semibold">Расходы маркетплейса</h3>
            <p className="text-xs text-muted">Суммы за всю продажу целиком, а не за единицу товара. Если расхода нет — оставьте 0.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Комиссия" name="commission">{money("commission")}</Field>
              <Field label="Логистика" name="logistics">{money("logistics")}</Field>
              <Field label="Реклама" name="advertising">{money("advertising")}</Field>
            </div>
          </div>
        </div>
        <Footer busy={busy} label="Добавить продажу" onCancel={onClose} />
      </form>
    </Drawer>
  );
}
