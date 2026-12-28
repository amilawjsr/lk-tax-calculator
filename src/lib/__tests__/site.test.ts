import { afterEach, expect, it, vi } from "vitest";
import { MAY_REACH, POLICY } from "../policy";
import { count } from "../visitors";
import { eraseAll, KEYS, keep, kept } from "../device";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllGlobals());

it("lets the page reach only the counter and the payslip readers", () => {
  expect(POLICY).toContain("default-src 'self'");
  // Every address the payslip reader uses is allowed, or it would be blocked
  const used = readFileSync("src/lib/paysheet-analyzer.ts", "utf8").match(/https:\/\/[a-z.]+\/(?=v1|openai|api\/)/g)!.map((m) => m.slice(0, -1));
  expect(used).toHaveLength(3);
  for (const u of used) expect(MAY_REACH).toContain(u);
  expect(MAY_REACH).toHaveLength(4);
});

it("trusts only a whole number above zero from the counter", () => {
  expect(count(12)).toBe(12);
  for (const odd of [0, -1, 1.5, "7", null, undefined, NaN, Infinity]) expect(count(odd)).toBeNull();
});

it("erases its own keys and nothing else", () => {
  const box = new Map<string, string>([...KEYS.map((k) => [k, "1"] as const), ["another site", "1"] as const]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) });
  eraseAll();
  expect([...box.keys()]).toEqual(["another site"]);
});

it("works when storage is refused", () => {
  vi.stubGlobal("localStorage", { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } });
  expect(() => keep("pay", "1")).not.toThrow();
  expect(kept("pay")).toBeNull();
});
