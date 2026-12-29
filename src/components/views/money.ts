import { sumCosts, vatOf } from "@/lib/costs";
import { formatNumber as n } from "@/lib/formatters";
import { CHARGES, ITEMS, VAT, insidePrice, landed } from "@/lib/spending";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { LAW_NOW, creep, fundWorth, nextHundred, oneOrTwo, underLaws, workFor } from "@/lib/truths";
import { shopTax } from "@/lib/world";
import { barScene, columnScene, ladderScene, riverScene, type DotKind, type Rect } from "../stage/scenes";
import { costsOf, hasExamples, legend, month, offerPlace, placeTitle, priceOf, rival, segs, segs2, segs3, sizeOf, tenth, wholeTax, workTime, type StageId, type StageView, type ViewInput } from "./shared";

/** The month, spending, and what a payslip never shows. */
export function moneyView(id: StageId, { p, b, t, today, d }: ViewInput): StageView | null {
  const w = d.word;
  switch (id) {
    case "home": {
      const left = b.netMonthly - sumCosts(costsOf(t, b.netMonthly));
      // Short screens gather the last costs into one stream, so each keeps room for a finger
      const river = (r: Rect) => riverScene(r, month(b, t, d, Math.max(2, Math.floor((r.h * 0.72) / 23) - (r.w >= 600 ? 0 : 3))));
      return {
        title: left < -0.5 ? d.home.short(n(-left)) : d.home.title(n(left), n(b.grossMonthly)),
        note: !hasExamples(t) ? d.home.note : t.costs?.some((c) => !c.guess) ? d.home.some : d.home.example,
        legend: costsOf(t, b.netMonthly).some((c) => vatOf(c) > 0.5) ? [{ kind: "vat", text: d.home.hidden }] : undefined,
        controls: ["costs", "plan", "report"],
        tiles: (r) => river(r).tiles,
        scene: (r) => river(r).scene,
      };
    }

    case "shop": {
      const bill = Math.max(1, t.bill);
      const inside = bill * insidePrice(VAT);
      const other = rival(t);
      const rate = shopTax(other);
      const goods = bill - inside;
      const there = rate === null ? null : (goods * rate) / 100;
      const parts = (v: number) => segs(["ink", goods, d.shop.goods], ["vat", v, d.shop.vat]);
      return {
        title: d.shop.title(n(bill), n(inside)),
        note: d.shop.note,
        legend: legend(["ink", d.shop.goods], ["vat", d.shop.vat]),
        controls: ["bill", "rival"],
        rupees: true,
        scene: (r) =>
          barScene(r, [
            { id: "here", t: "bill:LK", label: d.shop.here, cap: `${d.shop.vat} ${n(inside)}`, segs: parts(inside) },
            ...(there === null ? [] : [{ id: "there", t: `bill:${other}`, label: d.shop.there(d.place[other]), cap: `${d.shop.vat} ${n(there)}`, segs: parts(there) }]),
          ]),
      };
    }

    case "import": {
      const w2 = d.imports;
      const x = landed(t.item, priceOf(t), sizeOf(t), today);
      const name = w2.items[t.item];
      return {
        title: w2.title(name, n(x.price), n(x.tax)),
        // Vehicles carry an extra charge that is due to end
        note: ITEMS[t.item].rules(sizeOf(t)).surcharge ? (x.charges.surcharge ? w2.ending : w2.ended) : w2.note,
        legend: legend(["ink", w2.price], ["vat", w2.taxes]),
        controls: ["item", "itemPrice", ...(ITEMS[t.item].size ? ["itemSize" as const] : [])],
        scene: (r) =>
          ladderScene(
            r,
            [
              { id: "price", name: w2.price, value: x.price, kind: "ink", cap: n(x.price), t: "charge:price", whole: segs(["ink", x.price, ""]) },
              ...CHARGES.filter((c) => x.charges[c] > 0.5).map((c) => ({ id: c, name: w2.charges[c], value: x.charges[c], kind: "vat" as const, cap: `+${n(x.charges[c])}`, t: `charge:${c}` })),
              { id: "total", name: w2.total, value: x.total, kind: "ink", cap: n(x.total), t: "charge:total", whole: segs(["ink", x.price, ""], ["vat", x.tax, ""]) },
            ],
            x.total
          ),
      };
    }

    case "total": {
      const other = offerPlace(t);
      const [mine, theirs] = [wholeTax("LK", b, t), wholeTax(other, b, t)];
      const bar = (o: typeof mine) => segs2(["tax", o.tax, d.total.pay], ["vat", o.vat, d.total.shop], ["epf", o.social, d.world.social], ["keep", o.left, d.total.left]);
      const one = (v: number) => String(Number(v.toFixed(v < 10 ? 1 : 0)));
      return {
        title: d.total.title(one(mine.taken), n((b.grossMonthly * mine.taken) / 100)),
        note: d.total.note(d.place[other], one(theirs.taken)),
        legend: legend(["tax", d.total.pay], ["vat", d.total.shop], ["epf", d.world.social], ["keep", d.total.left]),
        controls: ["taxRival", "living"],
        scene: (r) =>
          barScene(r, [
            { id: "here", t: "whole:LK", label: d.place.LK, cap: d.total.of(one(mine.taken)), segs: bar(mine) },
            { id: "there", t: `whole:${other}`, label: placeTitle(other, d), cap: d.total.of(one(theirs.taken)), segs: bar(theirs) },
          ]),
      };
    }

    case "next": {
      const v = d.truths;
      const { all, more } = nextHundred(b, t.living, t.vatShare);
      const bar = (o: typeof all) => segs2(["epf", o.retire, v.next.retire], ["tax", o.tax, w.tax], ["vat", o.vat, d.total.shop], ["keep", o.left, v.next.left]);
      return {
        title: v.next.title(more.left.toFixed(0)),
        note: v.next.note,
        legend: legend(["epf", v.next.retire, more.retire], ["tax", w.tax], ["vat", d.total.shop], ["keep", v.next.left]),
        scene: (r) =>
          barScene(r, [
            { id: "all", t: "next:all", label: v.next.all, cap: v.of(all.left.toFixed(0)), segs: bar(all) },
            { id: "more", t: "next:more", label: v.next.more, cap: v.of(more.left.toFixed(0)), segs: bar(more) },
          ]),
      };
    }

    case "laws": {
      const v = d.truths.laws;
      const list = underLaws(b.taxableMonthly);
      const now = list.find((k) => k.id === LAW_NOW)!;
      const top = list.filter((k) => k !== now && k.year < now.year).reduce((x, k) => (k.share > x.share ? k : x));
      const none = list.every((k) => k.share < 0.05);
      return {
        title: none ? v.none : v.title(top.id, tenth(top.share), tenth(now.share)),
        note: v.note,
        scene: (r) => columnScene(r, list.map((k) => ({ id: k.id, t: `law:${k.id}`, label: k.id, cap: tenth(k.share), mine: k === now, segs: none ? segs2(["keep", 100, w.keep]) : segs2([k.id === "2027" ? "cost" : "tax", k.share, w.tax]) }))),
      };
    }

    case "creep": {
      const v = d.truths.creep;
      const list = creep(p, t.longPrices);
      const [first, last] = [list[0].share, list[10].share];
      const from = today ? today.getFullYear() : 0;
      return {
        title: last < 0.05 ? v.none : v.title(tenth(first), tenth(last)),
        note: v.note,
        legend: last < 0.05 ? legend(["keep", w.keep]) : legend(["tax", v.today, first * 10], ["vat", v.extra, (last - first) * 10]),
        controls: ["longPrices"],
        scene: (r) =>
          columnScene(
            r,
            list.map((k) => ({
              id: String(k.year), t: `creep:${k.year}`, label: from ? String(from + k.year) : `+${k.year}`, cap: k.year % 5 === 0 ? tenth(k.share) : undefined,
              segs: last < 0.05 ? segs2(["keep", 100, w.keep]) : segs2(["tax", Math.min(first, k.share), v.today], ["vat", k.share - first, v.extra]),
            })),
            { every: 5 }
          ),
      };
    }

    case "fund": {
      const v = d.truths.fund;
      const list = fundWorth();
      const end = list[list.length - 1];
      return {
        title: v.title(end.buys.toFixed(0)),
        note: v.note((end.rupees - 100).toFixed(0)),
        legend: legend(["epf", v.buys], ["ghost", v.lost]),
        scene: (r) =>
          columnScene(r, list.map((k) => ({ id: String(k.year), t: `fund:${k.year}`, label: String(k.year), cap: k.buys.toFixed(0), segs: segs2(["epf", k.buys, v.buys], ["ghost", 100 - k.buys, v.lost]) }))),
      };
    }

    case "couple": {
      const v = d.truths.couple;
      const { gross, one, half, more } = oneOrTwo(p);
      const bar = (s: SalaryBreakdown, k: number) => segs(["keep", s.netMonthly * k, w.keep], ["tax", s.apitMonthly * k, w.tax], ["epf", s.employeeEpfMonthly * k, w.epf], ["other", s.otherDeductionsMonthly * k, w.other]);
      return {
        title: more > 0.5 ? v.title(n(more)) : v.same,
        note: v.note,
        legend: legend(["keep", w.keep], ["tax", w.tax, one.apitMonthly], ["epf", w.epf, one.employeeEpfMonthly]),
        rupees: true,
        scene: (r) =>
          barScene(r, [
            { id: "one", t: "couple:one", label: v.one(n(gross)), cap: v.inHand(n(one.netMonthly)), segs: bar(one, 1) },
            { id: "two", t: "couple:two", label: v.two(n(gross / 2)), cap: v.inHand(n(half.netMonthly * 2)), segs: bar(half, 2) },
          ]),
      };
    }

    case "work": {
      const v = d.truths.work;
      const x = landed(t.item, priceOf(t), sizeOf(t), today);
      const o = workFor(b, x.price, x.tax);
      const kinds = { price: "ink", taxes: "vat", income: "tax", savings: "epf" } as const;
      const parts = Object.keys(kinds) as Array<keyof typeof kinds>;
      return {
        title: v.title(d.imports.items[t.item], o ? workTime(o.all, d) : "0"),
        note: v.note,
        controls: ["item", "itemPrice", ...(ITEMS[t.item].size ? ["itemSize" as const] : [])],
        scene: (r) =>
          !o ? { dots: [], labels: [], shapes: [], hot: [] } :
          ladderScene(
            r,
            [
              ...parts.filter((k) => o[k] > 0.005).map((k) => ({ id: k, name: v.parts[k], value: o[k], kind: kinds[k], cap: workTime(o[k], d), t: `work:${k}`, ...(k === "price" && { whole: segs3(["ink", o[k]]) }) })),
              { id: "all", name: v.parts.all, value: o.all, kind: "ink" as const, cap: workTime(o.all, d), t: "work:all", whole: segs3(...parts.map((k): [DotKind, number] => [kinds[k], o[k]])) },
            ],
            o.all
          ),
      };
    }
  }
  return null;
}
