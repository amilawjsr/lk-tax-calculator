import { hasTreaty, whoTaxes } from "@/lib/border";
import { formatCompactLKR, formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import { OUTLOOKS, comparePaths, outgrown, realOf, standStill, strayed } from "@/lib/future";
import { CHOICES, standing } from "@/lib/moving";
import { barScene, columnScene, rankScene, textWidth, type DotKind, type Rect, type Seg } from "../stage/scenes";
import { aheadOf, awayNote, basket, costsOf, expected, futures, legend, lifeCap, livesAhead, localMoney, missingIn, needName, needRows, needsOf, offerOf, offerPlace, rough, segs, rangeTitle, target, tenth, wayName, waysOf, workOf, type NeedId, type StageId, type StageView, type ViewInput } from "./shared";

/** The big picture: the years ahead, here and abroad. */
export function aheadView(id: StageId, { p, b, t, today, d }: ViewInput): StageView | null {
  switch (id) {
    case "still": {
      const list = standStill(p, costsOf(t, b.netMonthly), t.plan, t.longPrices);
      const { years } = t.plan;
      const v = d.still;
      const label = (k: number) => (today ? String(today.getFullYear() + k) : `+${k}`);
      const out = outgrown(list);
      const start = list[0].buys;
      return {
        title: out === 0 ? v.now : out !== null ? v.out(label(out)) : v.less(pct(1 - list[years].buys / start, 0), years),
        note: v.note(pct(t.longPrices)),
        legend: legend(["cost", v.costs], ["keep", v.left], ["tax", v.missing, list[20].costs - list[20].buys], ["ghost", v.eaten]),
        controls: ["longPrices"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            [0, 5, 10, 15, 20].map((k) => {
              const y = list[k];
              const missing = Math.max(0, y.costs - y.buys);
              return {
                id: String(k),
                t: `still:${k}`,
                label: label(k),
                mine: k === 0,
                cap: formatCompactLKR(Math.round(y.buys)),
                segs: segs(["cost", Math.min(y.costs, y.buys), v.costs], ["tax", missing, v.missing], ["keep", y.buys - y.costs, v.left], ["ghost", start - y.buys - missing, v.eaten]),
              };
            })
          ),
      };
    }

    case "ppp": {
      const place = target(t);
      const rows = basket(place);
      return {
        title: d.ppp.title(d.place[place], n(rows[0].v)),
        note: d.ppp.note,
        legend: legend(["ink", d.place.LK, Math.max(...rows.map((o) => o.v)) - 100], ["tax", d.ppp.dear, Math.max(...rows.map((o) => o.v)) - 100], ["keep", d.ppp.cheap, 100 - Math.min(...rows.map((o) => o.v))]),
        controls: ["place"],
        // A low picture keeps the first few, each still wide enough to touch
        scene: (r) =>
          barScene(
            r,
            rows.slice(0, Math.max(2, Math.floor(r.h / 40))).map((o) => ({
              id: o.id,
              t: `basket:${o.id}`,
              label: o.id === "all" ? d.ppp.all : d.ppp.parts[o.id],
              cap: n(o.v),
              segs: o.v > 100 ? segs(["ink", 100, d.place.LK], ["tax", o.v - 100, d.ppp.dear]) : segs(["keep", o.v, d.ppp.cheap], ["ghost", 100 - o.v, d.place.LK]),
            }))
          ),
      };
    }

    case "need": {
      const place = target(t);
      const o = needsOf(place, p, b, t);
      const v = d.need;
      const rows = needRows(place, p, b, t);
      const pay = expected(place, p, t);
      const { years } = t.plan;
      const own = !!t.offer && place === t.place;
      const works = d.plan.works[workOf(p, t)];
      return {
        title: o.gross ? v.title(d.place[place], localMoney(place, o.ask)) : v.after(d.place[place], localMoney(place, o.ask)),
        note: pay === null ? v.simple : pay >= o.ask ? (own ? v.offerYes(years) : v.yes(works, years)) : own ? v.offerNo(years) : v.no(works, years),
        legend: legend(["ink", v.needs], ...rows.filter((k) => k.id === "usual").map((k): [DotKind, string] => [k.kind, k.kind === "keep" ? v.enough : v.few]), ["other", v.pays, o.lowest ?? o.average ?? 0]),
        controls: pay === null ? ["place"] : ["place", "work", "offer"],
        scene: (r) => {
          const fit = Math.max(2, Math.floor(r.h / 40));
          // The most telling ones stay when there is little room
          const telling: NeedId[] = ["usual", o.beat !== null && o.beat > o.cover ? "beat" : "cover", "average", "lowest", "same", "cover"];
          const shown = telling.filter((k) => rows.some((q) => q.id === k)).slice(0, fit);
          return barScene(r, rows.filter((k) => shown.includes(k.id)).map((k) => ({ id: k.id, t: `need:${k.id}`, label: needName(k.id, t, place, d), cap: localMoney(place, k.value), segs: [{ kind: k.kind, value: k.value, text: "" }] })));
        },
      };
    }

    case "choose": {
      const place = d.place[offerPlace(t)];
      const { ways, match } = waysOf(p, b, t);
      const { years } = t.plan;
      const v = d.choose;
      const end = CHOICES.map((k) => ({ id: k, l: ways[k][years] }));
      const wins = standing(ways.away[years]) > standing(ways.stay[years]);
      const near = match !== null && match <= t.hike;
      return {
        title: !wins ? v.stay(place, years) : match === null ? v.only(place) : near ? v.jump(place, pct(match, 0)) : v.go(place, pct(match, 0)),
        note: !wins ? v.notes.stay : near ? v.notes.jump : v.notes.go,
        legend: legend(["keep", d.plan.cash], ["epf", d.plan.pot], ["tax", d.plan.begin.missing, Math.max(...end.map((o) => o.l.short))]),
        controls: ["place", "ahead", "hike"],
        rupees: true,
        scene: (r) =>
          barScene(
            r,
            end.map(({ id: k, l }) => ({
              id: k,
              t: `way:${k}`,
              label: wayName(k, t, d),
              cap: lifeCap(l, d),
              segs: l.short ? segs(["tax", missingIn(l, years), d.plan.begin.missing]) : segs(["keep", l.cash, d.plan.cash], ["epf", l.pot, d.plan.pot]),
            }))
          ),
      };
    }

    case "future": {
      const all = futures(p, costsOf(t, b.netMonthly), t);
      const list = all[t.outlook];
      const { years } = t.plan;
      const v = d.plan;
      const label = (k: number) => (today ? String(today.getFullYear() + k) : `+${k}`);
      // All three are drawn to one scale, so changing between them shows the difference
      const max = Math.max(...OUTLOOKS.map((o) => Math.max(0, all[o][years].cash) + all[o][years].pot));
      return {
        title: rangeTitle(all, years, today, d),
        note: d.range.how(pct(strayed(aheadOf(t), t.outlook).raise), pct(strayed(aheadOf(t), t.outlook).inflation)),
        legend: legend(["keep", v.cash], ["epf", v.pot], ["ghost", v.lost]),
        controls: ["outlook", "ahead"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            list.slice(0, years + 1).map((y) => {
              const real = realOf(y);
              const cash = Math.max(0, y.cash);
              return {
                id: String(y.year),
                t: `plan:${y.year}`,
                label: label(y.year),
                cap: y.year === years ? formatCompactLKR(Math.round(real.all)) : undefined,
                segs: segs(["keep", Math.max(0, real.cash), v.cash], ["epf", real.pot, v.pot], ["ghost", cash + y.pot - (cash + y.pot) / y.prices, v.lost]),
              };
            }),
            { every: years > 10 ? 5 : years > 5 ? 2 : 1, max }
          ),
      };
    }

    case "paths": {
      const { years } = t.plan;
      const v = d.plan;
      const ways = comparePaths(p, costsOf(t, b.netMonthly), t.plan, aheadOf(t), years).map((k) => ({ id: k.id, ...realOf(k.end) }));
      const best = [...ways].sort((x, y) => y.all - x.all)[0];
      const name = { job: d.contract.employee, local: d.contract.local, foreign: d.contract.foreign };
      return {
        title: best.id === "job" ? v.stay(years) : v.leave(name[best.id], rough(best.all - ways[0].all, d), years),
        note: v.waysNote,
        legend: legend(["keep", v.cash], ["epf", v.pot]),
        controls: ["plan", "years"],
        rupees: true,
        scene: (r) => barScene(r, ways.map((k) => ({ id: k.id, t: `path:${k.id}`, label: name[k.id], cap: formatCompactLKR(Math.round(k.all)), segs: segs(["keep", Math.max(0, k.cash), v.cash], ["epf", k.pot, v.pot]) }))),
      };
    }

    case "away": {
      const lives = livesAhead(p, costsOf(t, b.netMonthly), t);
      const v = d.plan;
      const { years } = t.plan;
      return {
        title: lives[0].short ? v.none : lives[0].id === "LK" ? v.home(years) : v.away(d.place[lives[0].id], years),
        note: awayNote(p, t, d),
        legend: legend(["keep", v.cash], ["epf", v.fund]),
        controls: ["ahead", "lifeGroup", "work", "skill"],
        rupees: true,
        // Those that do not work out stay on the list, so nobody has to wonder where they went
        scene: (r) => rankScene(r, lives.map((l) => ({ id: l.id, name: d.place[l.id], cap: lifeCap(l, d), segs: l.short ? [] : segs(["keep", l.cash, v.cash], ["epf", l.pot, v.fund]) })), "LK", Math.max(60, 14 + Math.max(...lives.map((l) => textWidth(lifeCap(l, d))))), 99, true),
      };
    }

    case "border": {
      const v = d.border;
      const id = offerPlace(t);
      const o = whoTaxes(t.moving, id, offerOf(p, t), p);
      const bar = (tax: number): Seg[] => [{ kind: "tax", value: tax, text: d.word.tax }, { kind: "ghost", value: 100 - tax, text: "" }];
      const cap = (tax: number) => (tax < 0.05 ? v.nothing : v.of100(tenth(tax)));
      const wide = (r: Rect) => r.w >= 720;
      const tall = (r: Rect) => (r.h < 250 ? 0 : Math.min(210, r.h * 0.42));
      const mid = (r: Rect) => ({ y: r.y + Math.max(0, (r.h - 460) / 2), h: Math.min(r.h, 460) });
      const under = (r: Rect) => tall(r) && tall(r) + 12;
      return {
        title: v.title[t.moving](d.place[id]),
        note: v.when[t.moving],
        controls: ["moving", "place"],
        board: [
          {
            cards: [
              ...(t.moving === "online" ? [] : [hasTreaty(id) ? { id: "treaty", title: v.treaty, text: v.treatyText(d.place[id]) } : { id: "none", title: v.noTreaty, text: v.credit }]),
              ...(t.moving === "contract" ? [{ id: "rent", title: v.rest, text: v.restText }] : [{ id: "bank", title: v.bank, text: v.bankText }]),
              { id: "epf", title: v.epf, text: t.moving === "online" ? v.epfNone : v.epfText },
              ...(t.moving === "contract" ? [{ id: "etf", title: v.etf, text: v.etfText }] : []),
            ],
          },
        ],
        steps: (r) => (wide(r) ? { ...mid(r), x: r.x + r.w * 0.54, w: r.w * 0.46 } : { ...r, y: r.y + under(r), h: r.h - under(r) }),
        scene: (r) => {
          const box = wide(r) ? { ...mid(r), x: r.x, w: r.w * 0.48 } : { ...r, h: tall(r) };
          if (!box.h) return { dots: [], labels: [], shapes: [], hot: [] };
          return barScene(box, [
            { id: "here", t: "takes:LK", label: v.takes(d.place.LK), cap: cap(o.here), segs: bar(o.here) },
            { id: "there", t: `takes:${id}`, label: v.takes(d.place[id]), cap: cap(o.there), segs: bar(o.there) },
          ]);
        },
      };
    }
  }
  return null;
}
