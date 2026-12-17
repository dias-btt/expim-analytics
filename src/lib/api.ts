import { NextResponse } from "next/server";
import { z } from "zod";
import { ValidationError } from "./inventory";
import { rubToKop } from "./money";

export function fail(e: unknown) {
  if (e instanceof ValidationError) {
    return NextResponse.json({ error: e.message, field: e.field }, { status: 422 });
  }
  if (e instanceof z.ZodError) {
    const i = e.issues[0];
    return NextResponse.json({ error: i.message, field: String(i.path[0] ?? "") }, { status: 422 });
  }
  console.error(e);
  return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
}

const num = (label: string) =>
  z.union([z.string(), z.number()], { error: `${label}: обязательное поле` }).transform((v, ctx) => {
    if (typeof v === "string" && v.trim() === "") {
      ctx.addIssue({ code: "custom", message: `${label}: обязательное поле` });
      return z.NEVER;
    }
    return v;
  });

export const money = (label: string) =>
  num(label).transform((v, ctx) => {
    try {
      return rubToKop(v);
    } catch {
      ctx.addIssue({ code: "custom", message: `${label}: неотрицательная сумма, не более 2 знаков после запятой` });
      return z.NEVER;
    }
  });

export const qty = z
  .union([z.string(), z.number()], { error: "Количество: обязательное поле" })
  .transform((v) => Number(typeof v === "string" && v.trim() === "" ? NaN : v))
  .pipe(z.number({ error: "Количество: введите число" }).int("Количество: целое число").positive("Количество: больше нуля"));
