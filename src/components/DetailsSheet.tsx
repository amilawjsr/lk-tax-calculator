"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { formatNumber } from "@/lib/formatters";
import { toSalaryInput, type Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { PaysheetScanner } from "./PaysheetScanner";
import { EXTRA_FIELDS } from "./stages";
import { Choice, MoneyInput } from "./ui";

export type DetailsTab = "parts" | "extras" | "scan";

const PARTS = [
  { key: "basic", name: "Basic pay", note: "Taxed, and earns EPF" },
  { key: "fixed", name: "Fixed allowances", note: "Taxed, and earns EPF. Cost of living, for example" },
  { key: "variable", name: "Other allowances", note: "Taxed, no EPF. Overtime, incentives, vehicle or fuel benefits" },
  { key: "exempt", name: "Claims with receipts", note: "Not taxed. Genuine work costs paid back to you" },
  { key: "other", name: "Other deductions", note: "Loans, insurance or welfare taken from your pay" },
] as const;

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
      aria-label="Pay details"
    >
      <div className="min-h-full px-6 pb-12 pt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-medium">Pay details</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-3 grid h-11 w-11 cursor-pointer place-items-center"
          >
            <X className="h-6 w-6" strokeWidth={1.5} />
          </button>
        </div>
        <div className="mt-2">
          <Choice
            label="How to enter pay"
            value={tab ?? "parts"}
            onChange={onTab}
            options={[
              { id: "parts", text: "My pay" },
              { id: "extras", text: "Other income" },
              { id: "scan", text: "Read payslip" },
            ]}
          />
        </div>

        {tab === "extras" ? (
          <div className="mt-6">
            {EXTRA_FIELDS.filter((f) => employee || !("only" in f)).map((f) => (
              <div key={f.key} className="flex items-center justify-between gap-6 border-b border-line py-4">
                <label htmlFor={`extra-${f.key}`} className="leading-snug">
                  {f.name}, {f.per}
                  <span className="block text-[0.95rem] text-soft">{f.note}</span>
                </label>
                <MoneyInput
                  id={`extra-${f.key}`}
                  value={profile.extras[f.key]}
                  onChange={(v) => onChange({ ...profile, extras: { ...profile.extras, [f.key]: v } })}
                  className="w-32 shrink-0 border-b border-mute py-1 text-right text-xl font-medium focus:border-ink"
                />
              </div>
            ))}
          </div>
        ) : tab !== "scan" ? (
          <>
            <div className="mt-6">
              {PARTS.filter((p) => employee || p.key === "basic").map((p) => (
                <div key={p.key} className="flex items-center justify-between gap-6 border-b border-line py-4">
                  <label htmlFor={`part-${p.key}`} className="leading-snug">
                    {employee ? p.name : "Profit a month"}
                    <span className="block text-[0.95rem] text-soft">
                      {employee ? p.note : "What clients pay you, less business costs"}
                    </span>
                  </label>
                  <MoneyInput
                    id={`part-${p.key}`}
                    value={profile[p.key]}
                    onChange={(v) => onChange({ ...profile, [p.key]: v })}
                    className="w-36 shrink-0 border-b border-mute py-1 text-right text-xl font-medium focus:border-ink"
                  />
                </div>
              ))}
              {employee && (
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-6 py-4">
                  <span className="leading-snug">
                    My employer pays EPF and ETF
                    <span className="block text-[0.95rem] text-soft">8% from you, 15% from them</span>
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
            <p className="mt-6 text-2xl font-light" aria-live="polite">
              You take home <b className="font-semibold">LKR {formatNumber(salary.netMonthly)}</b>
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
