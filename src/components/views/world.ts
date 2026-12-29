import land from "@/data/globe.json";
import { formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import { REVENUE, type RevenueId } from "@/lib/spending";
import { PEER_IDS, REGION_IDS, TAXED, against, home, known, lowWins, measure, median, members, outcome, samePay, taxedMembers, type CountryId, type GroupId, type Measure, type PlaceId } from "@/lib/world";
import { blocksScene, columnScene, crowdScene, duelScene, globeScene, ladderScene, packFaces, rankScene, type Block, type DotKind, type Duel, type Rect, type Seg } from "../stage/scenes";
import { SIDES, VERDICT, beside, dealOf, dealOrder, inOrder, legend, offerPlace, priceTrail, questions, rival, taxGroup, written, type Question, type StageId, type StageView, type ViewInput } from "./shared";

/** Sri Lanka next to other countries. */
export function worldView(id: StageId, { b, t, today, d }: ViewInput): StageView | null {
  const w = d.word;
  switch (id) {
    case "globe": {
      const by = t.measure;
      const mine = measure("LK", by, b)!;
      const places: Partial<Record<PlaceId, DotKind>> = {};
      const count = { "1": 0, "0": 0, "-1": 0 };
      for (const c of known) {
        const v = measure(c, by, b);
        if (v === null) continue;
        const verdict = String(against(v, mine, by)) as keyof typeof count;
        if (c !== "LK") count[verdict]++;
        places[c] = c === "LK" ? "ink" : VERDICT[verdict];
      }
      const all = count["1"] + count["0"] + count["-1"];
      const [more, less] = d.world.than[by];
      return {
        title: d.globe[by](count["1"], all),
        note: d.globe.notes[by],
        legend: legend(["keep", `${more} ${count["1"]}`], ["tax", `${less} ${count["-1"]}`], ["other", `${d.world.same} ${count["0"]}`, count["0"]], ["ghost", d.world.unknown]),
        controls: ["measure"],
        scene: (r) => globeScene(r, land, places, "LK", d.place),
      };
    }

    case "versus": {
      const other = rival(t);
      const asked = questions(other, b, d);
      const side = (c: PlaceId, v: number, by: Measure, best: boolean) => ({ id: c, name: d.place[c], value: v, cap: written(v, by), kind: (best ? "keep" : "other") as DotKind });
      const duels: Duel[] = asked
        .filter((q) => (SIDES[t.side] as Question["id"][]).includes(q.id))
        .map((q) => ({
          id: q.id, title: q.title, says: q.says,
          sides: [side(other, q.theirs, q.by, q.verdict > 0), side("LK", q.mine, q.by, q.verdict < 0)],
        }));
      const wins = asked.filter((q) => q.verdict > 0).length;
      return {
        title: wins ? d.versus.title(d.place[other], wins, asked.length) : d.versus.none(d.place[other]),
        note: d.versus.note,
        legend: legend(["keep", d.versus.wins]),
        controls: ["rival", "side"],
        scene: (r) => duelScene(r, duels),
      };
    }

    case "verdict": {
      const v = d.verdict;
      const other = offerPlace(t);
      const [mine, theirs] = [dealOf("LK", b, t), dealOf(other, b, t)];
      const paid = beside(mine.paid, theirs.paid, 0.5);
      const back = theirs.back === null ? "none" : beside(mine.back!, theirs.back, 0.3);
      const spot = (by: "paid" | "back") => {
        const list = dealOrder(by, b, t);
        return d.crowd.spot(list.findIndex((o) => o.id === "LK") + 1, list.length);
      };
      const each = (fill: (o: typeof mine) => Pick<Block, "parts" | "cap">): Block[] => [
        { id: "LK", name: d.place.LK, ...fill(mine) },
        { id: other, name: d.place[other], ...fill(theirs) },
      ];
      return {
        title: v.title[paid][back](d.place[other]),
        note: v.note(spot("paid"), spot("back")),
        legend: legend(["tax", d.total.pay], ["vat", d.total.shop], ["epf", d.world.social, theirs.social]),
        controls: ["taxRival"],
        scene: (r) =>
          blocksScene(r, [
            { t: "swap:paid", title: v.paid, blocks: each((o) => ({ parts: [["tax", o.tax], ["vat", o.vat], ["epf", o.social]], cap: o.paid.toFixed(1) })) },
            { t: "swap:back", title: v.back, blocks: each((o) => ({ parts: [["keep", o.back ?? 0]], cap: o.back?.toFixed(1) ?? "?" })) },
          ]),
      };
    }

    case "state": {
      const v = d.state;
      const parts = Object.entries(REVENUE.parts) as Array<[RevenueId, number]>;
      const kinds: Record<RevenueId, DotKind> = { vat: "vat", income: "tax", excise: "vat", trade: "vat", rest: "other" };
      return {
        title: v.title(String(Math.round((REVENUE.parts.income / REVENUE.now) * 100))),
        note: v.note(String(REVENUE.now), String(REVENUE.before)),
        legend: legend(["tax", v.fromPay], ["vat", v.fromBuying], ["other", v.parts.rest]),
        scene: (r) =>
          ladderScene(
            r,
            [
              ...parts.map(([id, value]) => ({ id, name: v.parts[id], value, kind: kinds[id], cap: value.toFixed(1), t: `revenue:${id}` })),
              { id: "all", name: v.all, value: REVENUE.now, kind: "ink", cap: String(REVENUE.now), t: "revenue:all", whole: parts.map(([id, value]) => ({ kind: kinds[id], value, text: "" })) },
            ],
            REVENUE.now
          ),
      };
    }

    case "crowd": {
      const by = t.measure;
      const list = inOrder(by, b);
      const place = list.findIndex((o) => o.id === "LK") + 1;
      const mine = measure("LK", by, b)!;
      const kinds = Object.fromEntries(list.map((o) => [o.id, o.id === "LK" ? "ink" : VERDICT[against(o.v, mine, by)]]));
      const [more, less] = d.world.than[by];
      const faces = (r: Rect) => packFaces(r, list.map((o) => o.id), "LK");
      return {
        title: d.crowd[by](place, list.length),
        note: d.crowd.note,
        legend: legend(["keep", more], ["tax", less], ["other", d.world.same]),
        controls: ["measure"],
        faces,
        scene: (r) => crowdScene(r, faces(r), kinds, "LK", `${d.place.LK}, ${d.crowd.spot(place, list.length)}`),
      };
    }

    case "groups": {
      const by = t.measure;
      const mine = measure("LK", by, b)!;
      const rows = (t.sort === "regions" ? REGION_IDS : PEER_IDS).flatMap((g) => {
        const list = members(g).map((c) => measure(c, by, b)).filter((v) => v !== null);
        // One country is not a group
        return list.length > 1 ? [{ id: g as string, group: g as GroupId, name: d.world.groups[g], v: median(list) }] : [];
      });
      const beaten = rows.filter((r) => against(r.v, mine, by) < 0).length;
      const sorted = [...rows, { id: "LK", group: undefined, name: d.place.LK, v: mine }].sort((x, y) => (lowWins(by) ? x.v - y.v : y.v - x.v));
      return {
        title: d.clusters[by](beaten, rows.length),
        note: d.clusters.note,
        legend: legend(["keep", d.world.than[by][0]], ["tax", d.world.than[by][1]]),
        controls: ["measure", "sort"],
        scene: (r) =>
          rankScene(
            r,
            sorted.map((o) => ({
              id: o.id, group: o.group, name: o.name, cap: written(o.v, by),
              segs: [{ kind: o.group ? VERDICT[against(o.v, mine, by)] : "ink", value: Math.max(0, o.v), text: d.world.measures[by] }],
            })),
            "LK",
            56,
            99,
            true
          ),
      };
    }

    case "members": {
      const by = t.measure;
      const mine = measure("LK", by, b)!;
      const rows = members(t.group).flatMap((c) => {
        const v = measure(c, by, b);
        return v === null ? [] : [{ id: c, v }];
      });
      const better = rows.filter((r) => against(r.v, mine, by) > 0).length;
      const sorted = [...rows, { id: "LK" as PlaceId, v: mine }].sort((x, y) => (lowWins(by) ? x.v - y.v : y.v - x.v));
      const about = t.group in d.world.about ? d.world.about[t.group as keyof typeof d.world.about] : null;
      return {
        title: `${d.world.groups[t.group]}: ${d.globe[by](better, rows.length)}`,
        note: about ? `${about}. ${d.globe.notes[by]}` : d.globe.notes[by],
        legend: legend(["keep", d.world.than[by][0]], ["tax", d.world.than[by][1]]),
        controls: ["measure", "group"],
        scene: (r) =>
          rankScene(
            r,
            sorted.map((o) => ({
              id: o.id, name: d.place[o.id], cap: written(o.v, by),
              segs: [{ kind: o.id === "LK" ? "ink" : VERDICT[against(o.v, mine, by)], value: Math.max(0, o.v), text: d.world.measures[by] }],
            })),
            "LK",
            56,
            99,
            true
          ),
      };
    }

    case "taxes": {
      const mine = home(b);
      const moved = TAXED.map((c) => outcome(c, samePay(c, b.grossMonthly)));
      const beaten = moved.filter((o) => o.share < mine.share).length;
      const shown = taxedMembers(taxGroup(t));
      const rows = [mine, ...moved.filter((o) => shown.includes(o.id as CountryId))].sort((x, y) => y.share - x.share);
      return {
        title: beaten ? d.taxes.title(beaten, TAXED.length) : d.taxes.none(TAXED.length),
        note: d.taxes.note,
        legend: legend(["keep", w.keep], ["tax", w.tax], ["epf", d.world.social]),
        controls: ["taxGroup"],
        scene: (r) =>
          rankScene(
            r,
            rows.map((o) => {
              const all = o.keep + o.tax + o.social;
              const part = (kind: DotKind, v: number, text: string): Seg => ({ kind, text, value: v / all });
              return {
                id: o.id, name: d.place[o.id], cap: pct(o.share, 0),
                segs: [part("keep", o.keep, w.keep), part("tax", o.tax, w.tax), part("epf", o.social, d.world.social)],
              };
            }),
            "LK",
            48
          ),
      };
    }

    case "prices": {
      const cols = priceTrail(t.place);
      const from = cols[0].year;
      const now = today?.getFullYear() ?? cols[cols.length - 1].year;
      const current = cols.find((c) => c.year === now) ?? cols[cols.length - 1];
      return {
        title: d.prices.title(d.place[t.place], from, n(current.cost)),
        note: d.prices.note,
        legend: cols.some((c) => c.forecast) ? legend(["tax", d.prices.past], ["ghost", d.prices.ahead]) : undefined,
        controls: ["place"],
        scene: (r) =>
          columnScene(
            r,
            cols.map((c) => ({
              id: String(c.year),
              t: `price:${t.place}:${c.year}`,
              label: r.w < 480 ? `'${String(c.year).slice(2)}` : String(c.year),
              mine: c === current,
              cap: c.year === from ? undefined : pct(c.rate / 100, r.w < 480 ? 0 : 1),
              segs: [{ kind: c.forecast ? "ghost" : "tax", value: c.cost, text: "" }],
            }))
          ),
      };
    }
  }
  return null;
}
