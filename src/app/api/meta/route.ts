import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listMarketplaces, listProducts } from "@/lib/reports";

export const dynamic = "force-dynamic";

export function GET() {
  const db = getDb();
  return NextResponse.json({ products: listProducts(db), marketplaces: listMarketplaces(db) });
}
