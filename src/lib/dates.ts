import type { Dict } from "./i18n";

interface TaxDate {
  id: "new" | "t10" | "q1" | "q2" | "q3" | "q4" | "final" | "return";
  month: number;
  day: number;
  /** Only matters to people who file or pay their own tax */
  self: boolean;
}

const DATES: TaxDate[] = [
  { id: "new", month: 4, day: 1, self: false },
  { id: "t10", month: 4, day: 30, self: false },
  { id: "q4", month: 5, day: 15, self: true },
  { id: "q1", month: 8, day: 15, self: true },
  { id: "final", month: 9, day: 30, self: true },
  { id: "q2", month: 11, day: 15, self: true },
  { id: "return", month: 11, day: 30, self: true },
  { id: "q3", month: 2, day: 15, self: true },
];

/** The next twelve months of tax dates, soonest first. */
export function upcomingDates(today: Date, files: boolean, d: Dict) {
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return DATES.filter((k) => files || !k.self)
    .map((k) => {
      let when = Date.UTC(today.getFullYear(), k.month - 1, k.day);
      if (when < base) when = Date.UTC(today.getFullYear() + 1, k.month - 1, k.day);
      return {
        id: k.id,
        text: d.dates[k.id],
        days: Math.round((when - base) / 86_400_000),
        when: d.date(new Date(when).getUTCDate(), d.months[new Date(when).getUTCMonth()]),
      };
    })
    .sort((a, b) => a.days - b.days);
}
