import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { overview } from "@/lib/reports";
import { resolveRange } from "@/lib/dates";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const { from, to } = resolveRange(q.get("from"), q.get("to"));
  return NextResponse.json(overview(getDb(), from, to));
}
