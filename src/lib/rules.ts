/**
 * Every Sri Lankan tax rule the site uses, in one place: its figure, when it starts and ends, and who says so.
 * When the law changes, add a line under the old one with its first day. Nothing else needs to change.
 * `scripts/alert.mjs` tells the owner when CHECKED is getting old or a rule is about to end.
 */
export const CHECKED = "2026-12-29";

export const SOURCES = {
  act2025: { name: "Inland Revenue (Amendment) Act No. 2 of 2025", url: "https://www.ird.gov.lk/en/publications/SitePages/tax_chart_2526.aspx?menuid=1404" },
  act2026: { name: "Inland Revenue (Amendment) Act No. 11 of 2026", url: "https://www.ird.gov.lk/en/Lists/Latest%20News%20%20Notices/Attachments/788/SEC_PN_IT_2026-02.pdf" },
  chart: { name: "Inland Revenue tax chart 2025/26", url: "https://www.ird.gov.lk/en/publications/SitePages/tax_chart_2526.aspx?menuid=1404" },
  guide: { name: "Inland Revenue return guide 2025/26", url: "https://www.ird.gov.lk/en/Downloads/IT_Individuals_Doc/Asmt_IIT_004_2025_2026_E.pdf" },
  budget: { name: "Budget 2027 speech, 12 November 2026", url: "https://www.treasury.gov.lk" },
  epf: { name: "Employees' Provident Fund Act No. 15 of 1958", url: "https://epf.lk" },
  etf: { name: "Employees' Trust Fund Act No. 46 of 1980", url: "https://www.etfb.lk" },
  gratuity: { name: "Payment of Gratuity Act No. 12 of 1983", url: "https://www.srilankalaw.lk/payment-of-gratuity-act/" },
  customs: { name: "Sri Lanka Customs tariff guide, 3 November 2026", url: "https://www.customs.gov.lk" },
  surcharge: { name: "Gazette 2501/88, reported by Newswire", url: "https://www.newswire.lk/2026/12/03/vehicle-prices-to-come-down-in-january-imf-report-reveals-govt-commitment/" },
} as const;
export type SourceId = keyof typeof SOURCES;

export interface Rule {
  value: number;
  /** First and last day. Without a first day, it was already running when this list began */
  from?: string;
  to?: string;
  /** A plan is announced and not yet law, so nothing is worked out with it unless the user picks it */
  plan?: true;
  source: SourceId;
}

const rules = <T extends string>(all: Record<T, Rule[]>) => all;
export const RULES = rules({
  /** Rupees a year with no income tax */
  relief: [{ value: 1_800_000, from: "2025-04-01", source: "act2025" }, { value: 1_950_000, from: "2027-04-01", plan: true, source: "budget" }],
  /** The most that foreign-currency service income pays when it comes in through a bank */
  foreignCap: [{ value: 0.15, from: "2025-04-01", source: "act2025" }],
  epfOwn: [{ value: 0.08, source: "epf" }],
  epfCompany: [{ value: 0.12, source: "epf" }],
  etf: [{ value: 0.03, source: "etf" }],
  /** Final tax on dividends from resident companies */
  dividend: [{ value: 0.15, source: "chart" }],
  capitalGains: [{ value: 0.1, to: "2026-06-02", source: "chart" }, { value: 0.15, from: "2026-06-03", source: "act2026" }],
  /** Held back by banks. It is a credit, not a final tax */
  interestHeld: [{ value: 0.1, from: "2025-04-01", source: "chart" }],
  rentHeld: [{ value: 0.1, source: "chart" }],
  feeHeld: [{ value: 0.05, source: "chart" }],
  rentRelief: [{ value: 0.25, source: "guide" }],
  solar: [{ value: 600_000, source: "guide" }],
  charity: [{ value: 75_000, source: "guide" }],
  /** Interest a year that a person with only a salary can earn without filing */
  smallInterest: [{ value: 5_000, from: "2025-04-01", source: "act2026" }],
  /** Money at retirement: rupees with no tax, then as many again at the lower rate, then the higher one */
  retireStep: [{ value: 10_000_000, source: "guide" }],
  retireLow: [{ value: 0.06, source: "guide" }],
  retireHigh: [{ value: 0.12, source: "guide" }],
  /** Whole years of work before gratuity is due, and the months of pay for each of them */
  gratuityYears: [{ value: 5, source: "gratuity" }],
  gratuityMonths: [{ value: 0.5, source: "gratuity" }],
  vat: [{ value: 0.18, source: "customs" }],
  levy: [{ value: 0.025, source: "customs" }],
  /** Extra charge on the duty of a vehicle. The government has told the IMF it ends on this day */
  carSurcharge: [{ value: 0.5, to: "2026-12-31", source: "surcharge" }],
});
export type RuleId = keyof typeof RULES;
export const RULE_IDS = Object.keys(RULES) as RuleId[];

/** The law on a day in Sri Lanka, written as 2026-12-31. Nothing when no law covers that day */
export const ruleOn = (id: RuleId, day: string): Rule | null =>
  [...RULES[id]].reverse().find((r) => !r.plan && (!r.from || r.from <= day) && (!r.to || day <= r.to)) ?? null;
/** The figure in force when the list was last checked */
export const rule = (id: RuleId): number => {
  const now = ruleOn(id, CHECKED);
  if (!now) throw new Error(`no ${id} in force on ${CHECKED}`);
  return now.value;
};
/** What is announced and not yet law */
export const planned = (id: RuleId) => RULES[id].find((r) => r.plan)?.value ?? null;
/** The day it is in Sri Lanka, whatever the clock here says */
export const dayInSriLanka = (t: Date) => new Date(t.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
