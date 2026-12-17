"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Boxes, LayoutDashboard, Menu, PackagePlus, ShoppingCart, X } from "lucide-react";

const items = [
  { href: "/", label: "Обзор", icon: LayoutDashboard },
  { href: "/products", label: "Товары и аналитика", icon: BarChart3 },
  { href: "/receipts", label: "Поступления", icon: PackagePlus },
  { href: "/sales", label: "Продажи", icon: ShoppingCart },
  { href: "/inventory", label: "Остатки", icon: Boxes },
];

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="EXPIM — на главную">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-white">E</span>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-wide text-ink">EXPIM</span>
        <span className="block text-[11px] text-muted">Commerce Intelligence</span>
      </span>
    </Link>
  );
}

export default function Nav() {
  const path = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const keep = new URLSearchParams();
  for (const k of ["from", "to"]) if (sp.get(k)) keep.set(k, sp.get(k)!);
  const qs = keep.toString() ? `?${keep}` : "";

  const links = (
    <ul className="flex flex-col gap-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <li key={href}>
            <Link
              href={`${href}${qs}`}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                active ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-canvas hover:text-ink"
              }`}
            >
              <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {/* desktop */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-line bg-white px-3 py-5 lg:flex">
        <div className="px-2 pb-6"><Logo /></div>
        <nav aria-label="Основная навигация">{links}</nav>
      </aside>
      {/* mobile */}
      <header className="sticky top-0 z-30 border-b border-line bg-white lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo />
          <button
            aria-label={open ? "Закрыть меню" : "Открыть меню"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-line"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
        {open && <nav aria-label="Основная навигация" className="border-t border-line px-3 py-3">{links}</nav>}
      </header>
    </>
  );
}
