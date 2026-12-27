interface TaxDate {
  id: string;
  month: number;
  day: number;
  text: string;
  /** Only matters to people who file or pay their own tax */
  self: boolean;
}

const DATES: TaxDate[] = [
  { id: "new", month: 4, day: 1, text: "New tax year", self: false },
  { id: "t10", month: 4, day: 30, text: "T10 from work", self: false },
  { id: "q4", month: 5, day: 15, text: "Instalment 4", self: true },
  { id: "q1", month: 8, day: 15, text: "Instalment 1", self: true },
  { id: "final", month: 9, day: 30, text: "Final payment", self: true },
  { id: "q2", month: 11, day: 15, text: "Instalment 2", self: true },
  { id: "return", month: 11, day: 30, text: "Return due", self: true },
  { id: "q3", month: 2, day: 15, text: "Instalment 3", self: true },
];

/** The next twelve months of tax dates, soonest first. */
export function upcomingDates(today: Date, files: boolean) {
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return DATES.filter((d) => files || !d.self)
    .map((d) => {
      let when = Date.UTC(today.getFullYear(), d.month - 1, d.day);
      if (when < base) when = Date.UTC(today.getFullYear() + 1, d.month - 1, d.day);
      return {
        id: d.id,
        text: d.text,
        days: Math.round((when - base) / 86_400_000),
        when: new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      };
    })
    .sort((a, b) => a.days - b.days);
}
