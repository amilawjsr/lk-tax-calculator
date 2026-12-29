import { scene, type DotKind, type DotTarget, type Rect, type Scene } from "./base";

/** Answers drawn in dots: a sheet to fill in, a sheet with money coming back, and a tick */
const MARKS: Record<"yes" | "refund" | "no", string[]> = {
  yes: [
    "ooooooooooo..", "o.........oo.", "o.........ooo", "o.tttttt....o", "o...........o", "o.tttttttt..o", "o...........o", "o.tttttttt..o", "o...........o", "o.ttttt.....o", "o...........o", "o.......ttt.o", "o...........o", "ooooooooooooo",
  ],
  refund: [
    "ooooooooooo..", "o.........oo.", "o.........ooo", "o.....k.....o", "o.....k.....o", "o.....k.....o", "o.....k.....o", "o..k..k..k..o", "o...k.k.k...o", "o....kkk....o", "o.....k.....o", "o...........o", "o...........o", "ooooooooooooo",
  ],
  no: [
    ".............", "............k", "...........kk", "..........kkk", ".........kkk.", "........kkk..", "k......kkk...", "kk....kkk....", "kkk..kkk.....", ".kkkkkk......", "..kkkk.......", "...kk........", ".............", ".............",
  ],
};
const KINDS: Record<string, DotKind> = { o: "other", t: "tax", k: "keep" };

export function markScene(rect: Rect, mark: keyof typeof MARKS): Scene {
  if (rect.h < 40) return scene([], {});
  const rows = MARKS[mark];
  const pitch = Math.min(rect.h / rows.length, rect.w / 13, 24);
  const x0 = rect.x + (rect.w - pitch * 13) / 2;
  const y0 = rect.y + (rect.h - pitch * rows.length) / 2;
  const dots: DotTarget[] = rows.flatMap((line, j) => [...line].flatMap((c, i) => (KINDS[c] ? [{ at: "spot" as const, x: x0 + (i + 0.5) * pitch, y: y0 + (j + 0.5) * pitch, r: pitch * 0.4, kind: KINDS[c] }] : [])));
  return scene(dots, { hot: [{ t: "filing:when", x: rect.x, y: rect.y, w: rect.w, h: rect.h }] });
}
