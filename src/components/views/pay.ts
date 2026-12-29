import { FACTS, mustFile } from "@/lib/filing";
import { GRATUITY_YEARS, MOST_YEARS, gratuity } from "@/lib/leaving";
import { upcomingDates } from "@/lib/dates";
import { formatCompactLKR, formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import { findMoves, isRaise, raiseImpact } from "@/lib/moves";
import { breakEvenRaise, compareContracts, computeYear, projectHorizon, salaryOf, scaleProfile } from "@/lib/profile";
import { barScene, columnScene, markScene, monthScene, paydayScene, stairScene, taxDays, taxFreedomDate, wheelScene, yearScene, yearsScene, type DotKind, type Rect, type Seg } from "../stage/scenes";
import { EPF_RETURN, POT_YEARS, legend, offerPlace, placeTitle, rough, roundTo3, segs, wholeTax, type StageId, type StageView, type ViewInput } from "./shared";

/** Pay, the tax on it, savings, and what to do. */
export function payView(id: StageId, { p, b, t, today, d }: ViewInput): StageView | null {
  const employee = p.mode === "employee";
  const w = d.word;
  const taxed = b.apitMonthly > 0.5;
  switch (id) {
    case "payday":
      return {
        title: d.payday.title(pct(b.takeHomeRatio, 0)),
        note: d.payday.note,
        controls: ["mode"],
        rupees: true,
        scene: (r) => paydayScene(r, b, d),
      };

    case "bands": {
      const treads = b.slabs
        .filter((s) => s.monthlyTaxableInSlab > 0.5)
        .map((s) => ({ amount: s.monthlyTaxableInSlab, rate: s.rate, t: `band:${s.index}`, name: s.rate ? d.band(pct(s.rate, 0)) : w.taxFree }));
      const spare = b.nextSlab && b.nextSlab.monthlyHeadroom < b.taxableMonthly ? b.nextSlab.monthlyHeadroom : 0;
      return {
        title: taxed ? d.bands.title(pct(b.marginalTaxRate, 0), pct(b.effectiveTaxRate)) : d.bands.free,
        note: taxed ? d.bands.note(n(b.apitMonthly)) : undefined,
        legend: taxed ? legend(["tax", w.tax], ["keep", w.notTax]) : undefined,
        scene: (r) => stairScene(r, treads.length ? treads : [{ amount: 1, rate: 0, name: w.taxFree }], d, { spare }),
      };
    }

    case "days": {
      const days = taxDays(b);
      const epf = Math.round((b.employeeEpfMonthly / b.grossMonthly) * 365);
      const other = offerPlace(t);
      const o = wholeTax(other, b, t);
      const theirs = { tax: Math.round(o.tax * 3.65), social: Math.round(o.social * 3.65) };
      const until = (k: number) => (k > 0 ? d.days.until(taxFreedomDate(k, d)) : d.days.never);
      return {
        title: days > 0 ? d.days.title(taxFreedomDate(days, d)) : d.days.none,
        note: t.beside ? d.days.beside(d.place[other], until(theirs.tax)) + (theirs.social ? `. ${d.days.then(theirs.social)}` : "") : d.days.note,
        legend: t.beside
          ? legend(["tax", w.tax], ["epf", d.world.social], ["keep", w.yours])
          : legend(["tax", d.days.count(days, w.tax), days], ["epf", d.days.count(epf, w.epf), epf], ["keep", w.yours]),
        controls: ["beside"],
        scene: (r) =>
          t.beside
            ? yearsScene(r, [
                { id: "LK", label: d.place.LK, cap: until(days), tax: days, social: epf },
                { id: other, label: placeTitle(other, d), cap: until(theirs.tax), ...theirs },
              ])
            : yearScene(r, b, d),
      };
    }

    case "ladder": {
      const at = (f: number) => salaryOf(scaleProfile(p, f));
      const twice = at(2).apitMonthly;
      return {
        title: taxed
          ? d.ladder.title(String(Number((twice / b.apitMonthly).toFixed(1))))
          : twice > 0.5
            ? d.ladder.first(n(twice))
            : d.ladder.none,
        note: d.ladder.note,
        legend: legend(["keep", w.keep], ["other", w.other, b.otherDeductionsMonthly], ["epf", w.epf, b.employeeEpfMonthly], ["tax", w.tax]),
        scene: (r) =>
          columnScene(
            r,
            [0.5, 1, 1.5, 2, 3, 5].map((f) => {
              const s = at(f);
              const part = (kind: DotKind, v: number, text: string): Seg => ({ kind, text, value: (Math.max(0, v) / s.grossMonthly) * 100 });
              return {
                id: String(f),
                t: `salary:${f}`,
                label: formatCompactLKR(s.grossMonthly),
                mine: f === 1,
                cap: pct(s.takeHomeRatio, 0),
                segs: [
                  part("keep", s.netMonthly, w.keep),
                  part("other", s.otherDeductionsMonthly, w.other),
                  part("epf", s.employeeEpfMonthly, w.epf),
                  part("tax", s.apitMonthly, w.tax),
                ].filter((x) => x.value > 0.05),
              };
            }),
            { under: d.ladder.under, over: d.ladder.over }
          ),
      };
    }

    case "raise": {
      const lost = b.netMonthly * t.inflation;
      return {
        title: d.raise.title(pct(breakEvenRaise(p, t.inflation))),
        note: d.raise.note,
        legend: legend(["keep", d.raise.gain], ["tax", w.tax, raiseImpact(p, 0.3).tax], ["epf", w.epf, b.employeeEpfMonthly], ["ghost", d.raise.lost]),
        controls: ["inflation"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            [5, 10, 15, 20, 25, 30].map((k) => {
              const up = raiseImpact(p, k / 100);
              const real = up.net - lost;
              return {
                id: String(k),
                t: `raise:${k}`,
                label: `${k}%`,
                cap: `${real > 0 ? "+" : ""}${formatCompactLKR(real)}`,
                segs: segs(["tax", up.tax, w.tax], ["epf", up.epf, w.epf], ["ghost", Math.min(lost, up.net), d.raise.lost], ["keep", real, d.raise.gain]),
              };
            }),
            { under: d.raise.under, over: d.raise.over }
          ),
      };
    }

    case "contract": {
      const c = d.contract;
      const cost = employee ? b.totalCtcMonthly : b.grossMonthly;
      const options = compareContracts(cost, p.year);
      return {
        title: c.title(n(options[2].inHand - options[0].inHand)),
        note: c.note(n(cost)),
        legend: legend(["keep", c.hand], ["epf", c.savings], ["tax", w.tax, Math.max(...options.map((o) => o.tax))]),
        rupees: true,
        scene: (r) =>
          barScene(
            r,
            options.map((o) => ({
              id: o.id,
              t: `deal:${o.id}`,
              label: c[o.id],
              cap: r.w < 320 ? n(o.inHand) : c.inHand(n(o.inHand)),
              segs: segs(["keep", o.inHand, c.hand], ["epf", o.savings, c.savings], ["tax", o.tax, w.tax]),
            }))
          ),
      };
    }

    case "budget": {
      const now = salaryOf(p, "now").apitMonthly;
      const then = salaryOf(p, "2027").apitMonthly;
      const saved = now - then;
      const free = segs(["keep", b.grossMonthly, w.income]);
      return {
        title: saved > 0.5 ? d.budget.title(n(saved)) : d.budget.none,
        note: d.budget.note,
        legend: now > 0.5 ? legend(["tax", w.tax], ["keep", d.budget.back, saved]) : legend(["keep", w.taxFree]),
        rupees: now > 0.5,
        scene: (r) =>
          barScene(r, [
            { id: "now", t: "rules:now", label: d.budget.now, cap: n(now), segs: now > 0.5 ? segs(["tax", now, w.tax]) : free },
            { id: "then", t: "rules:2027", label: d.budget.then, cap: n(then), segs: now > 0.5 ? segs(["tax", then, w.tax], ["keep", saved, d.budget.back]) : free },
          ]),
      };
    }

    case "pot": {
      const points = projectHorizon(p, {
        raise: t.raise, inflation: t.longPrices, switchYear: null, switchBump: 0, epfReturn: EPF_RETURN, livingCosts: 0, years: POT_YEARS,
      });
      const end = points[POT_YEARS];
      return {
        title: d.pot.title(POT_YEARS, rough(end.pot, d)),
        note: d.pot.note(rough(end.pot / Math.pow(1 + t.longPrices, POT_YEARS), d), pct(EPF_RETURN)),
        legend: legend(["epf", d.pot.paid], ["keep", d.pot.interest]),
        controls: ["raise"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            points.slice(1).map((q) => ({
              id: String(q.year),
              t: `pot:${q.year}`,
              label: d.pot.years(q.year),
              cap: q.year === POT_YEARS ? rough(q.pot, d) : undefined,
              segs: segs(["epf", q.paidIn, d.pot.paid], ["keep", q.pot - q.paidIn, d.pot.interest]),
            })),
            { every: r.w < 320 ? 10 : 5, from: 1 }
          ),
      };
    }

    case "living": {
      const day = t.living * 30;
      const left = b.netMonthly * (1 - t.living);
      return {
        title: t.living > 1.001 ? d.living.out(Math.max(1, Math.floor(30 / t.living))) : d.living.title(Math.max(1, Math.round(day))),
        note: left < -1 ? d.living.short(n(-left)) : d.living.left(n(left), rough(left * 12, d)),
        legend: legend(["ink", d.living.living], ["keep", d.living.save, left]),
        controls: ["living"],
        scene: (r) => monthScene(r, day),
      };
    }

    case "year": {
      const y = computeYear(p);
      const treads = y.blocks.map((k) => ({ t: `source:${k.source}`, amount: k.amount, rate: k.rate, name: d.source[k.source] }));
      const due = Math.round(y.balance);
      return {
        title: due > 0 ? d.year.due(n(due)) : due < 0 ? d.year.back(n(-due)) : d.year.settled,
        note: d.year.note(n(y.totalTax), n(y.withheld)),
        legend: legend(["tax", w.tax, y.totalTax], ["keep", w.notTax]),
        controls: ["extras"],
        scene: (r) => stairScene(r, treads.length ? treads : [{ amount: 1, rate: 0, name: w.income }], d, { names: true }),
      };
    }

    case "moves": {
      const m = d.moves;
      const moves = findMoves(p, t.inflation);
      const raise = moves.find(isRaise);
      const more = raise ? pct(breakEvenRaise(p, t.inflation)) : "";
      const now = b.netMonthly;
      const later = now / (1 + t.inflation);
      const bars = [
        { id: "today", t: `move:${raise?.id}`, label: m.today, cap: m.buys(n(now)), segs: segs(["keep", now, w.keep]) },
        { id: "same", t: `move:${raise?.id}`, label: m.same, cap: m.lost(n(roundTo3(now - later))), segs: segs(["keep", later, w.keep], ["tax", now - later, w.tax]) },
        { id: "more", t: `move:${raise?.id}`, label: m.more(more), cap: m.buys(n(now)), segs: segs(["keep", now, w.keep]) },
      ];
      const wide = (r: Rect) => r.w >= 720;
      // Side by side, both start at the same height
      const beside = (r: Rect) => ({ y: r.y + Math.max(0, (r.h - 480) / 2), h: Math.min(r.h, 480) });
      const barsTall = (r: Rect) => (r.h < 230 ? 0 : Math.min(230, Math.max(150, r.h * 0.4)));
      const under = (r: Rect) => barsTall(r) && barsTall(r) + 14;
      const rest = moves.filter((k) => !isRaise(k));
      return {
        title: !raise ? m.none : t.inflation < 0.0005 ? m.flat : m.title(pct(t.inflation), more),
        note: raise ? m.note : undefined,
        controls: ["inflation"],
        moves: rest,
        steps: (r) => (wide(r) ? { ...beside(r), x: r.x + r.w * 0.54, w: r.w * 0.46 } : { ...r, y: r.y + under(r), h: r.h - under(r) }),
        scene: (r) => {
          const box = wide(r) ? { ...beside(r), x: r.x, w: r.w * 0.48 } : { ...r, h: barsTall(r) };
          return box.h && raise ? barScene(box, bars) : { dots: [], labels: [], shapes: [], hot: [] };
        },
      };
    }

    case "dates": {
      const files = computeYear(p).needsReturn;
      const dates = today ? upcomingDates(today, files, d) : [];
      const next = dates[0];
      const what = next?.text.replace(" ", "\u00a0");
      return {
        title: !next ? d.dates.empty : next.days === 0 ? d.dates.today(what) : d.dates.title(what, next.days),
        note: files ? d.dates.files : d.dates.simple,
        controls: ["share"],
        scene: (r) => wheelScene(r, dates),
      };
    }

    case "leave": {
      const v = d.leaving;
      const mine = gratuity(p, t.worked);
      const most = Math.min(MOST_YEARS, Math.max(10, t.worked + 3));
      const first = gratuity(p, GRATUITY_YEARS);
      return {
        title: mine.due ? v.title(mine.years, rough(mine.kept, d)) : v.wait(GRATUITY_YEARS - mine.years, rough(first.kept, d)),
        note: v.note,
        legend: legend(["keep", v.kept], ["tax", w.tax, gratuity(p, most).tax], ["ghost", v.notYet]),
        controls: ["worked"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            Array.from({ length: most }, (_, i) => {
              const g = gratuity(p, i + 1);
              return {
                id: String(i + 1),
                t: `gratuity:${i + 1}`,
                label: String(i + 1),
                mine: i + 1 === t.worked,
                cap: i + 1 === t.worked && g.due ? formatCompactLKR(Math.round(g.kept)) : undefined,
                segs: g.due ? segs(["keep", g.kept, v.kept], ["tax", g.tax, w.tax]) : segs(["ghost", g.earned, v.notYet]),
              };
            }),
            { every: most > 20 && r.w < 480 ? 5 : r.w < 480 && most > 12 ? 2 : 1, under: v.under }
          ),
      };
    }

    case "file": {
      const v = d.filing;
      const { answer, why, facts } = mustFile(p, t.facts);
      const wide = (r: Rect) => r.w >= 720;
      const tall = (r: Rect) => Math.min(170, Math.max(70, r.h * 0.3));
      const mid = (r: Rect) => ({ y: r.y + Math.max(0, (r.h - 560) / 2), h: Math.min(r.h, 560) });
      const under = (r: Rect) => tall(r) + 10;
      return {
        title: v.title[answer],
        note: answer === "yes" ? v.because(why.map((f) => v.facts[f][0])) : v.note[answer],
        board: [{ title: v.pick, cards: FACTS.map((f) => ({ id: f, title: v.facts[f][0], text: v.facts[f][1], on: facts[f], patch: { facts: { ...t.facts, [f]: !facts[f] } } })) }, { title: v.ready, cards: [{ id: "papers", title: v.papers[0], text: v.papers[1] }, { id: "notice2", title: v.anyway[0], text: v.anyway[1] }] }],
        steps: (r) => (wide(r) ? { ...mid(r), x: r.x + r.w * 0.44, w: r.w * 0.56 } : { ...r, y: r.y + under(r), h: r.h - under(r) }),
        scene: (r) => {
          const box = wide(r) ? { ...mid(r), x: r.x, w: r.w * 0.4 } : { ...r, h: tall(r) };
          return markScene(box, answer);
        },
      };
    }
  }
  return null;
}
