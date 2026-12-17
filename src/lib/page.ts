import { resolveRange } from "./dates";

export type SP = Promise<Record<string, string | string[] | undefined>>;

export async function rangeFrom(sp: SP) {
  const q = await sp;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return resolveRange(one(q.from), one(q.to));
}
