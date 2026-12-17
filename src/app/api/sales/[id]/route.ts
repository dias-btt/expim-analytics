import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { saleDetail } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const d = saleDetail(getDb(), Number(id));
  return d ? NextResponse.json(d) : NextResponse.json({ error: "Продажа не найдена" }, { status: 404 });
}
