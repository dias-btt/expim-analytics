import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { addSale } from "@/lib/inventory";
import { listSales } from "@/lib/reports";
import { fail, money, qty } from "@/lib/api";

export const dynamic = "force-dynamic";

const zero = (label: string) => z.union([z.string(), z.number()]).optional().transform((v) => (v === undefined || v === "" ? 0 : v)).pipe(money(label));

const body = z.object({
  soldOn: z.string({ error: "Дата: обязательное поле" }),
  marketplaceId: z.coerce.number({ error: "Маркетплейс: обязательное поле" }).int(),
  productId: z.string({ error: "Товар: обязательное поле" }).min(1, "Товар: обязательное поле"),
  quantity: qty,
  unitPrice: money("Цена продажи"),
  commission: zero("Комиссия"),
  logistics: zero("Логистика"),
  advertising: zero("Реклама"),
});

export function GET() {
  return NextResponse.json(listSales(getDb()));
}

export async function POST(req: NextRequest) {
  try {
    const b = body.parse(await req.json().catch(() => ({})));
    const r = addSale(getDb(), {
      soldOn: b.soldOn, marketplaceId: b.marketplaceId, productId: b.productId, quantity: b.quantity,
      unitPriceKop: b.unitPrice, commissionKop: b.commission, logisticsKop: b.logistics, advertisingKop: b.advertising,
    });
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
