"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber, formatShortPercent } from "@/lib/formatters";
import { grossOf, withGross, type Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { useSize } from "../hooks";
import { Choice, Lkr, MoneyInput, Num, SalarySlider, Swatch } from "../ui";
import { DotField } from "./DotField";
import { SCENES, dotUnit, holeRatio, isTight, taxDays, taxFreedomDate, type Rect } from "./scenes";

export const STORY_STEPS = ["pay", "split", "bands", "days", "cost"] as const;

function Panel({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className="panel absolute inset-0 flex flex-col justify-start gap-3 md:justify-center md:gap-6"
      data-active={active}
      inert={!active}
    >
      {React.Children.map(children, (child, i) => (
        <div style={{ "--i": i } as React.CSSProperties}>{child}</div>
      ))}
    </div>
  );
}

export function Story({
  profile,
  salary,
  onChange,
  onDetails,
}: {
  profile: Profile;
  salary: SalaryBreakdown;
  onChange: (p: Profile) => void;
  onDetails: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const { ref, w, h } = useSize<HTMLDivElement>();
  const wide = w >= 860;

  useEffect(() => {
    const onScroll = () => {
      const el = root.current;
      if (!el) return;
      const each = el.offsetHeight / STORY_STEPS.length;
      const at = Math.floor((-el.getBoundingClientRect().top + each * 0.45) / each);
      setStep(Math.max(0, Math.min(STORY_STEPS.length - 1, at)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const rect: Rect = useMemo(
    () =>
      wide
        ? { x: w * 0.44, y: 88, w: w * 0.56 - 56, h: h - 88 - 110 }
        : { x: 14, y: 62, w: w - 28, h: h * (h < 700 ? 0.44 : 0.52) - 62 },
    [wide, w, h]
  );
  const scene = useMemo(
    () => (w > 0 && salary.grossMonthly > 0 ? SCENES[step](rect, salary) : null),
    [w, step, rect, salary]
  );

  const gross = grossOf(profile);
  const unit = dotUnit(gross);
  const employee = profile.mode === "employee";
  const days = taxDays(salary);
  const ctc = salary.totalCtcMonthly;
  const top = salary.slabs.filter((s) => s.monthlyTaxableInSlab > 0).at(-1);
  const topRate = top?.rate ?? 0;
  const holeWidth = Math.min(rect.w, rect.h) * (holeRatio(rect) - 0.02);

  return (
    <div ref={root} className="relative">
      <div className="absolute inset-0" aria-hidden>
        {STORY_STEPS.map((id, i) => (
          <div key={id} id={id} className="absolute h-px w-full" style={{ top: `${i * 20}%` }} />
        ))}
      </div>
      <div ref={ref} className="sticky top-0 h-svh min-h-[560px] overflow-hidden">
        <DotField scene={scene} sceneIndex={step} />

        {/* The figure in the open centre of the halo is the input itself */}
        <div
          className={`glide absolute flex flex-col items-center text-center ${step === 0 && w > 0 ? "" : "pointer-events-none scale-90 opacity-0"}`}
          style={{
            left: rect.x + rect.w / 2 - holeWidth / 2,
            top: rect.y + rect.h / 2,
            width: holeWidth,
            translate: "0 -52%",
          }}
          inert={step !== 0}
        >
          <label htmlFor="gross" className="text-[0.95rem] text-soft">
            {isTight(rect) ? "LKR" : employee ? "You earn, LKR" : "You make, LKR"}
          </label>
          <MoneyInput
            id="gross"
            value={gross}
            onChange={(v) => onChange(withGross(profile, v))}
            className="display w-full border-b border-line text-center font-medium focus:border-ink"
            fontSize={Math.min(76, (holeWidth * 1.55) / Math.max(6, formatNumber(gross).length))}
          />
          <span className="mt-1.5 text-[0.95rem] text-soft">{isTight(rect) ? "a month" : "a month, before tax"}</span>
        </div>

        <div key={step} className="pointer-events-none absolute inset-0">
          {scene?.labels.map((l) => (
            <div
              key={l.id}
              className="stage-label absolute whitespace-nowrap leading-tight"
              style={{
                left: l.x,
                top: l.y,
                transform: `translateX(${l.align === "center" ? "-50%" : l.align === "right" ? "-100%" : "0"})`,
                textAlign: l.align,
              }}
            >
              {l.value && (
                <div className={`font-medium ${l.id === "ctc" ? (isTight(rect) ? "text-2xl" : "text-4xl md:text-5xl") : "text-xl md:text-2xl"}`}>
                  {l.value}
                </div>
              )}
              <div className="flex items-center justify-center gap-1.5 text-[0.85rem] text-soft">
                {l.kind && <Swatch kind={l.kind} />}
                {l.text}
              </div>
            </div>
          ))}
        </div>

        <div
          aria-hidden
          className={`glide pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center gap-2 text-[0.95rem] text-soft [@media(max-height:700px)]:hidden ${step === 0 ? "" : "opacity-0"}`}
        >
          Scroll to follow the money
          <span className="relative block h-7 w-px bg-line">
            <span className="cue absolute -left-[2.5px] top-0 h-1.5 w-1.5 rounded-full bg-tax" />
          </span>
        </div>

        <div
          className={
            wide
              ? "absolute bottom-24 left-0 top-20 ml-[max(2.5rem,calc((100%-72rem)/2))] w-[36%] max-w-md"
              : `absolute inset-x-5 bottom-24 sm:inset-x-10 ${h < 700 ? "top-[46%]" : "top-[54%]"}`
          }
        >
          <Panel active={step === 0}>
            <h1 className="display text-[2.6rem] md:text-7xl">
              You keep <b><Lkr value={salary.netMonthly} /></b>
            </h1>
            <p className="max-w-sm text-soft">
              {salary.apitMonthly > 0
                ? `Each dot is LKR ${formatNumber(unit)}. The red ones go to tax.`
                : `Each dot is LKR ${formatNumber(unit)}. None of it is taxed at this level.`}
            </p>
            <SalarySlider gross={gross} onChange={(v) => onChange(withGross(profile, v))} />
            <div className="flex flex-wrap items-center justify-between gap-x-6">
              <Choice
                label="How you earn"
                value={profile.mode}
                onChange={(mode) => onChange({ ...profile, mode })}
                options={[
                  { id: "employee", text: "Salary" },
                  { id: "foreign", text: "Foreign clients" },
                ]}
              />
              <button
                type="button"
                onClick={onDetails}
                className="min-h-11 cursor-pointer text-soft underline decoration-line underline-offset-4 hover:text-ink"
              >
                Pay details
              </button>
            </div>
          </Panel>

          <Panel active={step === 1}>
            <h2 className="display text-4xl md:text-6xl [@media(max-height:700px)_and_(max-width:859px)]:text-[1.9rem]">
              {salary.apitMonthly > 0 ? (
                <><b><Lkr value={salary.apitMonthly} /></b> leaves for good</>
              ) : (
                <>Nothing goes to tax</>
              )}
            </h2>
            <p className="max-w-sm text-soft">
              {salary.employeeEpfMonthly > 0
                ? `The LKR ${formatNumber(salary.employeeEpfMonthly)} of EPF is different. It is still yours, earning interest until you retire.`
                : employee
                  ? "You have no EPF coming out, so nothing is being saved for you either."
                  : "Nobody takes EPF from foreign-client income, so retirement saving is up to you."}
            </p>
            <p className="text-soft">
              Out of every 100 you earn,{" "}
              <span className="font-medium text-ink">
                {formatShortPercent(salary.takeHomeRatio).replace("%", "")} reaches your account.
              </span>
            </p>
          </Panel>

          <Panel active={step === 2}>
            <h2 className="display text-4xl md:text-6xl [@media(max-height:700px)_and_(max-width:859px)]:text-[1.9rem]">
              {topRate > 0 ? (
                <>
                  Your top rate is {formatShortPercent(topRate, 0)}. You pay{" "}
                  <b>{formatShortPercent(salary.effectiveTaxRate)}</b>
                </>
              ) : (
                <>You are inside the tax-free ring</>
              )}
            </h2>
            <p className="max-w-md text-soft">
              {topRate > 0
                ? "Each ring is a tax band. It fills before the next one starts, so a higher rate only touches the rupees inside it."
                : `Tax starts above LKR ${formatNumber(salary.regime.monthlyRelief)} a month. The empty rings are what lies beyond.`}
            </p>
            {topRate > 0 && (
              <dl className="flex max-w-md">
                {salary.slabs
                  .filter((b) => b.rate > 0 && b.monthlyTaxableInSlab > 0)
                  .map((b) => (
                    <div key={b.index} className="flex-1 border-t border-mute pt-2 leading-tight">
                      <dt className="text-xl font-medium">{formatShortPercent(b.rate, 0)}</dt>
                      <dd className="text-[0.95rem] text-soft">{formatNumber(b.monthlyTax)}</dd>
                    </div>
                  ))}
              </dl>
            )}
            <p className="hidden max-w-sm text-[0.95rem] text-soft [@media(min-height:760px)]:block">
              The shape is a sandakada pahana, the moonstone at the foot of old Sri Lankan temple steps.
            </p>
          </Panel>

          <Panel active={step === 3}>
            <h2 className="display text-4xl md:text-6xl [@media(max-height:700px)_and_(max-width:859px)]:text-[1.9rem]">
              {days > 0 ? (
                <>You work for tax until <b>{taxFreedomDate(days)}</b></>
              ) : (
                <>Every day of the year is yours</>
              )}
            </h2>
            <p className="max-w-sm text-soft">
              The tax year opens on 1 April. {days > 0
                ? `Paid in days instead of rupees, your tax takes ${days} of them, or about ${Math.round(salary.effectiveTaxRate * 480)} minutes of an eight-hour day.${salary.employeeEpfMonthly > 0 ? " Amber days fill your EPF." : ""}`
                : "At this income none of its days go to tax."}
            </p>
            {days > 0 && (
            <p className="text-soft">
              That is <span className="font-medium text-ink"><Lkr value={salary.apitAnnual} /></span> over the year.
            </p>
            )}
          </Panel>

          <Panel active={step === 4}>
            <h2 className="display text-4xl md:text-6xl [@media(max-height:700px)_and_(max-width:859px)]:text-[1.9rem]">
              {salary.totalEmployerContributionsMonthly > 0 ? (
                <>Your employer adds <b><Lkr value={salary.totalEmployerContributionsMonthly} /></b> you never see</>
              ) : (
                <>No one adds anything on top</>
              )}
            </h2>
            <p className="max-w-sm text-soft">
              {salary.totalEmployerContributionsMonthly > 0
                ? `The hollow ring is 12% EPF and 3% ETF. Of every 100 the company spends on you, ${Math.round((salary.netMonthly / ctc) * 100)} arrives in your account.`
                : "An employee on the same pay would get another 15% in EPF and ETF. Price your work with that in mind."}
            </p>
            {salary.totalRetirementSavingsMonthly > 0 && (
              <p className="text-soft [@media(max-height:600px)]:hidden">
                Your retirement fund grows by{" "}
                <span className="font-medium text-ink">
                  <Num value={salary.totalRetirementSavingsMonthly} prefix={"LKR\u00a0"} />
                </span>{" "}
                a month.
              </p>
            )}
          </Panel>
        </div>
      </div>
      {/* Scroll distance. The stage above stays put while this passes. */}
      <div aria-hidden style={{ height: `${(STORY_STEPS.length - 1) * 110}svh` }} />
    </div>
  );
}
