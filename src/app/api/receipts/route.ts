import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { addReceipt } from "@/lib/inventory";
import { listReceipts } from "@/lib/reports";
import { fail, money, qty } from "@/lib/api";

export const dynamic = "force-dynamic";

const body = z.object({
  receivedOn: z.string({ error: "Дата: обязательное поле" }),
  productId: z.string({ error: "Товар: обязательное поле" }).min(1, "Товар: обязательное поле"),
  quantity: qty,
  unitCost: money("Закупочная цена"),
});

export function GET() {
  return NextResponse.json(listReceipts(getDb()));
}

export async function POST(req: NextRequest) {
  try {
    const b = body.parse(await req.json().catch(() => ({})));
    const r = addReceipt(getDb(), { receivedOn: b.receivedOn, productId: b.productId, quantity: b.quantity, unitCostKop: b.unitCost });
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
