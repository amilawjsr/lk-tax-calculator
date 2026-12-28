import { describe, expect, it } from "vitest";
import { writePdf } from "../pdf";

describe("the PDF writer", () => {
  const jpeg = new Uint8Array([255, 216, 0, 10, 13, 255, 217]);
  const file = writePdf([{ jpeg, width: 10, height: 20 }, { jpeg, width: 10, height: 20 }], { title: "ඔබේ LK", lang: "si", link: "https://example.com/(a)" });
  const raw = Array.from(file, (b) => String.fromCharCode(b)).join("");

  it("points at every object where it really is", () => {
    const table = Number(raw.match(/startxref\n(\d+)/)![1]);
    expect(raw.slice(table, table + 4)).toBe("xref");
    const starts = [...raw.slice(table).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    expect(starts).toHaveLength(4 + 2 * 3);
    starts.forEach((s, i) => expect(raw.slice(s).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it("keeps pictures whole and titles in any script", () => {
    expect(raw.split(String.fromCharCode(...jpeg))).toHaveLength(3);
    expect(raw).toContain("/Count 2");
    expect(raw).toContain("<FEFF0d94");
    expect(raw).toContain("example.com/\\(a\\)");
  });
});
