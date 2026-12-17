import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { inventoryLots, stockByProduct } from "@/lib/reports";
import { resolveRange } from "@/lib/dates";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const { to } = resolveRange(req.nextUrl.searchParams.get("from"), req.nextUrl.searchParams.get("to"));
  const db = getDb();
  return NextResponse.json({ asOf: to, stock: stockByProduct(db, to), lots: inventoryLots(db, to) });
}
