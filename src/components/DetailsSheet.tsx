"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { formatNumber } from "@/lib/formatters";
import { toSalaryInput, type Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { useLang } from "./hooks";
import { PaysheetScanner } from "./PaysheetScanner";
import { EXTRA_FIELDS } from "./stages";
import { Choice, MoneyInput, Rich } from "./ui";

export type DetailsTab = "parts" | "extras" | "scan";

const PARTS = ["basic", "fixed", "variable", "exempt", "other"] as const;

export function DetailsSheet({
  tab,
  onTab,
  profile,
  salary,
  onChange,
  onClose,
}: {
  /** The page to show, or null when closed */
  tab: DetailsTab | null;
  onTab: (t: DetailsTab) => void;
  profile: Profile;
  salary: SalaryBreakdown;
  onChange: (p: Profile) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = tab !== null;
  const { d } = useLang();
  const w = d.sheet;
  const employee = profile.mode === "employee";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={d.ui.details}
    >
      <div className="min-h-full px-6 pb-12 pt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-medium">{d.ui.details}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={d.ui.close}
            className="-mr-3 grid h-11 w-11 cursor-pointer place-items-center"
          >
            <X className="h-6 w-6" strokeWidth={1.5} />
          </button>
        </div>
        <div className="mt-2">
          <Choice
            label={w.how}
            value={tab ?? "parts"}
            onChange={onTab}
            options={[
              { id: "parts", text: w.parts },
              { id: "extras", text: w.extras },
              { id: "scan", text: w.scan },
            ]}
          />
        </div>

        {tab === "extras" ? (
          <div className="mt-6">
            {EXTRA_FIELDS.filter((f) => employee || !f.employeeOnly).map((f) => (
              <div key={f.key} className="flex items-center justify-between gap-6 border-b border-line py-4">
                <label htmlFor={`extra-${f.key}`} className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                  {w[f.key][0]}
                  <span className="block text-[0.95rem] text-soft">{w[f.key][1]}</span>
                </label>
                <MoneyInput
                  id={`extra-${f.key}`}
                  value={profile.extras[f.key]}
                  onChange={(v) => onChange({ ...profile, extras: { ...profile.extras, [f.key]: v } })}
                  className="w-28 shrink-0 sm:w-32 border-b border-mute py-1 text-right text-xl font-medium focus:border-ink"
                />
              </div>
            ))}
          </div>
        ) : tab !== "scan" ? (
          <>
            <div className="mt-6">
              {PARTS.filter((key) => employee || key === "basic").map((key) => {
                const [name, note] = employee ? w[key] : w.profit;
                return (
                <div key={key} className="flex items-center justify-between gap-6 border-b border-line py-4">
                  <label htmlFor={`part-${key}`} className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                    {name}
                    <span className="block text-[0.95rem] text-soft">
                      {note}
                    </span>
                  </label>
                  <MoneyInput
                    id={`part-${key}`}
                    value={profile[key]}
                    onChange={(v) => onChange({ ...profile, [key]: v })}
                    className="w-28 shrink-0 sm:w-36 border-b border-mute py-1 text-right text-xl font-medium focus:border-ink"
                  />
                </div>
                );
              })}
              {employee && (
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-6 py-4">
                  <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                    {w.epf[0]}
                    <span className="block text-[0.95rem] text-soft">{w.epf[1]}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={profile.epf}
                    onChange={(e) => onChange({ ...profile, epf: e.target.checked })}
                    className="h-6 w-6 accent-ink"
                  />
                </label>
              )}
            </div>
            <div className="border-t border-line pt-4">
              <p className="text-soft">{d.ui.rules}</p>
              <Choice
                label={d.ui.rules}
                value={profile.year}
                onChange={(year) => onChange({ ...profile, year })}
                options={[
                  { id: "now", text: d.ui.rulesNow },
                  { id: "2027", text: d.ui.rules2027 },
                ]}
              />
            </div>
            <p className="mt-6 text-2xl font-light [&_b]:font-semibold" aria-live="polite">
              <Rich text={w.takeHome(formatNumber(salary.netMonthly))} />
            </p>
          </>
        ) : (
          <div className="mt-6">
            <PaysheetScanner
              salaryState={toSalaryInput({ ...profile, mode: "employee" })}
              onApplyToCalculator={(s) => {
                onChange({
                  ...profile,
                  mode: "employee",
                  basic: s.basicSalary,
                  fixed: s.fixedAllowances,
                  variable: s.variableAllowances,
                  exempt: s.exemptReimbursements,
                  other: s.otherDeductions,
                  epf: true,
                });
                onClose();
              }}
            />
          </div>
        )}
      </div>
    </dialog>
  );
}
