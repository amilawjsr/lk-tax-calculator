/** A small PDF writer: one picture to a page. Drawing the pages first is what lets Sinhala and Tamil come out right. */

export interface PdfPage {
  /** A finished page, as JPEG */
  jpeg: Uint8Array;
  width: number;
  height: number;
}

/** A4, in points */
const [W, H] = [595.28, 841.89];

/** Any text, in the one form every reader understands */
const text = (s: string) => `<FEFF${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("")}>`;

/** `link` opens when the foot of a page is pressed. */
export function writePdf(pages: PdfPage[], info: { title: string; lang: string; link: string }): Uint8Array<ArrayBuffer> {
  const ascii = new TextEncoder();
  const parts: Uint8Array[] = [];
  const starts: number[] = [];
  let size = 0;
  const put = (...list: Array<string | Uint8Array>) => {
    for (const x of list) {
      const bytes = typeof x === "string" ? ascii.encode(x) : x;
      parts.push(bytes);
      size += bytes.length;
    }
  };
  /** Numbers must be used in order: 1 catalog, 2 page list, 3 title, 4 link, then three for each page */
  const object = (...body: Array<string | Uint8Array>) => {
    starts.push(size);
    put(`${starts.length} 0 obj\n`, ...body, "\nendobj\n");
  };
  put("%PDF-1.4\n", new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(`<< /Type /Catalog /Pages 2 0 R /Lang (${info.lang}) /ViewerPreferences << /DisplayDocTitle true >> >>`);
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 3} 0 R`).join(" ")}] >>`);
  object(`<< /Title ${text(info.title)} >>`);
  object(`<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [36 20 300 46] /A << /S /URI /URI (${info.link.replace(/[()\\]/g, "\\$&")}) >> >>`);
  pages.forEach((p, i) => {
    const at = 5 + i * 3;
    const draw = `q ${W} 0 0 ${H} 0 0 cm /P Do Q`;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /P ${at + 2} 0 R >> >> /Contents ${at + 1} 0 R /Annots [4 0 R] >>`);
    object(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, "\nendstream");
  });
  const table = size;
  put(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n`, ...starts.map((s) => `${String(s).padStart(10, "0")} 00000 n \n`));
  put(`trailer\n<< /Size ${starts.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
