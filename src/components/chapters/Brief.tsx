"use client";

import React, { useMemo, useState } from "react";
import { formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import { raiseImpact } from "@/lib/moves";
import { computeYear, salaryOf, type Profile } from "@/lib/profile";
import { useToday } from "../hooks";
import { Chapter, Seen } from "../ui";

interface TaxDate {
  month: number;
  day: number;
  text: string;
  /** Only matters to people who file or pay their own tax */
  self: boolean;
}

const DATES: TaxDate[] = [
  { month: 4, day: 1, text: "New tax year. Budget 2027 rates start here if passed", self: false },
  { month: 4, day: 30, text: "Employer gives you your T10 certificate", self: false },
  { month: 5, day: 15, text: "Fourth instalment for the year just ended", self: true },
  { month: 8, day: 15, text: "First instalment", self: true },
  { month: 9, day: 30, text: "Last day to settle the previous year", self: true },
  { month: 11, day: 15, text: "Second instalment", self: true },
  { month: 11, day: 30, text: "Income tax return due", self: true },
  { month: 2, day: 15, text: "Third instalment", self: true },
];

const SOURCES = [
  ["Inland Revenue Department tax chart 2025/26", "https://www.ird.gov.lk/en/publications/SitePages/tax_chart_2526.aspx?menuid=1404"],
  ["Inland Revenue (Amendment) Act No. 02 of 2025", "https://documents.gov.lk/view/acts/2025/3/02-2025_E.pdf"],
  ["IRD notice on Amendment Act No. 11 of 2026", "https://www.ird.gov.lk/en/Lists/Latest%20News%20%20Notices/Attachments/794/SEC_PN_IT_2026-02_E.pdf"],
  ["Budget 2027 tax changes, Lanka Business Online", "https://www.lankabusinessonline.com/2026/11/12/budget-2027-sri-lanka-raises-tax-free-threshold-to-rs-1-95-mn-widens-income-tax-brackets/"],
  ["Inflation, November 2026, Central Bank", "https://www.cbsl.gov.lk/en/news/ccpi-inflation-november-2026"],
  ["EPF declared interest rates", "https://epf.lk/?page_id=239"],
] as const;

export function Brief({ profile, link }: { profile: Profile; link: () => string }) {
  const year = useMemo(() => computeYear(profile), [profile]);
  const answers = useAnswers(profile, year);
  return (
    <Chapter id="brief" night>
      <Seen>
        <h2 className="display max-w-4xl text-5xl md:text-8xl">
          Questions worth <b>asking</b>
        </h2>
      </Seen>
      <div className="mt-14 md:mt-20">
        {answers.map(([q, short, long]) => (
          <details key={q} className="group border-t border-line last:border-b">
            <summary className="grid cursor-pointer list-none gap-x-16 gap-y-1 py-6 md:grid-cols-[6fr_5fr] md:items-baseline">
              <span className="text-soft group-open:text-ink">{q}</span>
              <span className="flex items-baseline justify-between gap-4 text-2xl font-medium leading-tight">
                {short}
                <span aria-hidden className="glide font-light text-soft group-open:rotate-45">+</span>
              </span>
            </summary>
            <p className="max-w-2xl pb-8 text-soft">{long}</p>
          </details>
        ))}
      </div>

      <Calendar files={year.needsReturn} />

      <div className="mt-28 grid gap-14 md:mt-40 md:grid-cols-2 md:gap-20">
        <Share profile={profile} link={link} />
        <div>
          <h3 className="text-2xl font-medium">Where the rules come from</h3>
          <ul className="mt-4">
            {SOURCES.map(([name, href]) => (
              <li key={href}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center underline decoration-mute underline-offset-4 hover:decoration-ink"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[0.95rem] text-soft">
            For residents and Sri Lankan citizens. Budget 2027 figures are proposals. This is a planning tool,
            so check with a tax adviser or the Inland Revenue Department before you file.
          </p>
        </div>
      </div>
    </Chapter>
  );
}

function useAnswers(profile: Profile, year: ReturnType<typeof computeYear>) {
  return useMemo(() => {
    const s = salaryOf(profile);
    const next = raiseImpact(profile, 0.1);
    const employee = profile.mode === "employee";
    const free = s.regime.monthlyRelief;
    const list: Array<[string, string, string]> = [
      [
        "What is my real tax rate?",
        pct(s.effectiveTaxRate),
        `Your highest band is ${pct(s.slabs.find((b) => b.isMarginal)?.rate ?? 0, 0)}, but the first LKR ${n(free)} a month is free and the bands climb slowly from there. LKR ${n(s.apitMonthly)} out of LKR ${n(s.grossMonthly)} is what counts.`,
      ],
    ];
    if (s.nextSlab) {
      list.push([
        "How close am I to the next band?",
        `LKR ${n(s.nextSlab.monthlyHeadroom)} away`,
        `Above LKR ${n(s.nextSlab.nextThresholdMonthly)} a month, each extra rupee is taxed at ${pct(s.nextSlab.nextRate, 0)}. Everything below that line keeps its current rate, so there is no reason to turn a raise down.`,
      ]);
    }
    list.push([
      "What is a 10% raise really worth?",
      `LKR ${n(next.net)} a month`,
      `The raise is LKR ${n(next.gross)} before tax. LKR ${n(next.tax)} goes to tax${next.epf > 0 ? ` and LKR ${n(next.epf)} to your EPF` : ""}.`,
    ]);
    if (employee) {
      list.push(
        [
          "What do I cost my employer?",
          `LKR ${n(s.totalCtcAnnual)} a year`,
          `That is your gross pay plus LKR ${n(s.totalEmployerContributionsMonthly * 12)} of EPF and ETF. Compare offers on this figure, because two jobs with the same gross can differ if one pays EPF on basic only. Gratuity, insurance and leave come on top.`,
        ],
        [
          "What happens to tax when I leave with a lump sum?",
          "First LKR 10 million is free",
          "Gratuity and ETF are taxed separately from salary: nothing on the first LKR 10 million, 6% on the next LKR 10 million and 12% beyond. The payer can hold back 12% above LKR 5 million, so you may have some to reclaim. EPF paid from an approved fund is not taxed.",
        ],
        [
          "Can I use my EPF before I retire?",
          "Up to 30%, for a home or health",
          "You need ten years of contributions and more than LKR 300,000 in the fund. It covers buying or building a home, settling a housing loan, or medical treatment. Otherwise it opens at 55 for men and 50 for women.",
        ]
      );
    } else {
      list.push(
        [
          "How much of each invoice should I set aside?",
          pct(s.effectiveTaxRate),
          `Move that share into a separate account the day you are paid. On this income each quarterly instalment is about LKR ${n(s.apitAnnual / 4)}.`,
        ],
        [
          "What would cost me the 15% ceiling?",
          "Missing any one of three tests",
          "The service must be used outside Sri Lanka, the client must pay in foreign currency, and the money must be brought in through a Sri Lankan bank. Income that fails is taxed at the normal rates, up to 36%.",
        ]
      );
    }
    list.push([
      "Do I have to file a return?",
      year.needsReturn ? "Yes" : "Not with only a salary",
      year.needsReturn
        ? "You have income beyond a salary taxed by your employer. The return for a tax year ending in March is due by 30 November. Filing late costs at least LKR 50,000, plus LKR 10,000 a month, up to LKR 400,000."
        : "If your only income is a salary with tax deducted, plus up to LKR 5,000 of interest, no return is needed. If the department has already opened a file for you, keep filing until it is closed. You would also file to claim solar or charity relief.",
    ]);
    return list;
  }, [profile, year]);
}

function Calendar({ files }: { files: boolean }) {
  const today = useToday();
  const upcoming = useMemo(() => {
    if (!today) return [];
    return DATES.filter((d) => files || !d.self)
      .map((d) => {
        const thisYear = new Date(today.getFullYear(), d.month - 1, d.day);
        const when = thisYear >= today ? thisYear : new Date(today.getFullYear() + 1, d.month - 1, d.day);
        return { ...d, when, days: Math.round((when.getTime() - today.getTime()) / 86_400_000) };
      })
      .sort((a, b) => a.days - b.days);
  }, [today, files]);
  const next = upcoming[0];
  return (
    <Seen className="mt-28 min-h-80 md:mt-40">
      <h3 className="display max-w-4xl text-4xl md:text-6xl">
        {next ? (
          <>Your next tax date is in <b>{next.days === 1 ? "1 day" : `${next.days} days`}</b></>
        ) : (
          "Your tax dates"
        )}
      </h3>
      <div className="relative mt-12 hidden h-8 md:block" aria-hidden>
        <div className="grow-x absolute inset-x-0 top-1/2 h-0.5 bg-line" />
        {upcoming.map((d, i) => (
          <span
            key={d.text}
            className={`pop absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${i === 0 ? "h-6 w-6 bg-tax" : "h-3.5 w-3.5 bg-ink"}`}
            style={{ left: `${1 + (d.days / 366) * 98}%`, "--i": i * 8 } as React.CSSProperties}
          />
        ))}
      </div>
      <ol className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-4">
        {upcoming.map((d) => (
          <li key={d.text}>
            <div className="text-2xl font-medium">
              {d.when.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}
            </div>
            <div className="text-soft">{d.text}</div>
          </li>
        ))}
      </ol>
    </Seen>
  );
}

function Share({ profile, link }: { profile: Profile; link: () => string }) {
  const [done, setDone] = useState<string | null>(null);
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(`${what} copied`);
    } catch {
      setDone("Your browser blocked copying");
    }
  };
  const summary = () => {
    const s = salaryOf(profile);
    const y = computeYear(profile);
    return [
      `Income: LKR ${n(s.grossMonthly)} a month`,
      `Take-home: LKR ${n(s.netMonthly)}`,
      `Income tax: LKR ${n(s.apitMonthly)} (${pct(s.effectiveTaxRate)})`,
      `EPF from pay: LKR ${n(s.employeeEpfMonthly)}`,
      `Employer cost: LKR ${n(s.totalCtcMonthly)}`,
      `Total tax for the year, all income: LKR ${n(y.totalTax)}`,
      `Left to settle: LKR ${n(y.balance)}`,
      `Rules: ${s.regime.name}`,
    ].join("\n");
  };
  const button =
    "min-h-12 cursor-pointer rounded-full border border-mute px-6 transition-colors hover:border-ink hover:bg-ink hover:text-ground";
  return (
    <div>
      <h3 className="text-2xl font-medium">Take it with you</h3>
      <p className="mt-3 max-w-md text-soft">
        Your figures stay in this browser. A copied link has them written inside it, so share it only with people
        who may see your pay.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className={button} onClick={() => copy("Summary", summary())}>Copy summary</button>
        <button type="button" className={button} onClick={() => copy("Link", link())}>Copy link</button>
      </div>
      <p role="status" className="mt-3 min-h-6 text-soft">{done}</p>
    </div>
  );
}
