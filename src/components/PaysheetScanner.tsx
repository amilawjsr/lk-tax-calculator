"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  AI_PROVIDERS,
  SAMPLE_LK_PAYSLIP_RESULT,
  analyzePaysheetWithAI,
  type AiProviderId,
  type ExtractedLineItem,
  type PaysheetExtractionResult,
} from "@/lib/paysheet-analyzer";
import { formatLKR, formatPercent } from "@/lib/formatters";
import { calculateSalary, type SalaryInput } from "@/lib/tax-engine";

interface PaysheetScannerProps {
  salaryState: SalaryInput;
  onApplyToCalculator: (next: SalaryInput) => void;
}

const CATEGORY_LABELS: Record<ExtractedLineItem["category"], string> = {
  basic: "Basic · EPF + APIT",
  fixed_epf: "Fixed · EPF + APIT",
  variable_non_epf: "Variable · APIT Only",
  exempt_reimbursement: "Exempt Claim",
  apit_tax: "Reported APIT",
  employee_epf: "Reported EPF 8%",
  employer_contribution: "Employer EPF/ETF",
  other_deduction: "Other Deduction",
};

export function PaysheetScanner({
  salaryState,
  onApplyToCalculator,
}: PaysheetScannerProps) {
  // Strictly kept in ephemeral React state (RAM only) — never persisted anywhere.
  const [provider, setProvider] = useState<AiProviderId>("gemini");
  const [apiKey, setApiKey] = useState<string>("");
  const [showKey, setShowKey] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PaysheetExtractionResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const providerInfo = AI_PROVIDERS[provider];

  const auditBreakdown = useMemo(() => {
    if (!result) return null;
    return calculateSalary({
      ...salaryState,
      basicSalary: result.basicSalary,
      fixedAllowances: result.fixedAllowances,
      variableAllowances: result.variableAllowances,
      exemptReimbursements: result.exemptReimbursements,
      otherDeductions: result.otherDeductions,
      includeEpfEtf: true,
    });
  }, [result, salaryState]);

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    const allowed = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
    ];
    if (!allowed.includes(file.type)) {
      setError("Please upload a PNG, JPG, WebP image, or PDF payslip.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("File exceeds 10 MB limit. Please upload a smaller payslip.");
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError("Please drag & drop or select a payslip image/PDF first.");
      return;
    }
    setError(null);
    setIsAnalyzing(true);
    try {
      const extracted = await analyzePaysheetWithAI({
        file: selectedFile,
        provider,
        apiKey,
      });
      setResult(extracted);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to analyze payslip."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleClearSession = () => {
    setApiKey("");
    setSelectedFile(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleApply = () => {
    if (!result) return;
    onApplyToCalculator({
      ...salaryState,
      basicSalary: result.basicSalary,
      fixedAllowances: result.fixedAllowances,
      variableAllowances: result.variableAllowances,
      exemptReimbursements: result.exemptReimbursements,
      otherDeductions: result.otherDeductions,
      includeEpfEtf: true,
    });
  };

  const apitVariance =
    result && auditBreakdown && result.payslipReportedApit !== null
      ? Math.round(result.payslipReportedApit - auditBreakdown.apitMonthly)
      : null;

  const epfVariance =
    result && auditBreakdown && result.payslipReportedEpf !== null
      ? Math.round(
          result.payslipReportedEpf - auditBreakdown.employeeEpfMonthly
        )
      : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT PANEL: BYOK CONFIG + DRAG & DROP UPLOAD */}
      <aside className="lg:col-span-5 space-y-4">
        {/* Zero-Storage Privacy Guarantee Card */}
        <div className="rounded-xl border border-[var(--fg-primary)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="h-4 w-4 shrink-0 mt-0.5 text-[var(--fg-primary)]"
              strokeWidth={1.75}
            />
            <div className="space-y-1 text-xs">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-primary)]">
                Zero-Storage · Session-Only Privacy
              </p>
              <p className="text-[var(--fg-secondary)] leading-relaxed">
                Your API key and payslip exist{" "}
                <strong className="text-[var(--fg-primary)]">
                  only in temporary browser memory
                </strong>
                . Nothing is ever stored in cookies, localStorage, or any
                backend server — closing or refreshing this tab permanently
                wipes both your key and payslip.
              </p>
            </div>
          </div>
        </div>

        {/* Free AI Provider & BYOK Input */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
                Free-Tier AI Model (BYOK)
              </p>
              <h2 className="text-sm font-medium mt-0.5">
                Choose provider & paste session key
              </h2>
            </div>
            {(apiKey || selectedFile || result) && (
              <button
                type="button"
                onClick={handleClearSession}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] px-2 py-1 font-mono text-[10px] text-[var(--fg-secondary)] hover:border-[var(--fg-primary)] hover:text-[var(--fg-primary)] transition-colors cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                Wipe Session
              </button>
            )}
          </div>

          {/* Provider selector */}
          <div className="grid grid-cols-3 gap-1.5">
            {(["gemini", "groq", "openrouter"] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setProvider(id);
                  setError(null);
                }}
                className={`rounded-lg border px-2 py-2 text-center font-mono text-[11px] transition-colors cursor-pointer ${
                  provider === id
                    ? "border-[var(--fg-primary)] bg-[var(--fg-primary)] text-[var(--bg-surface)] font-medium"
                    : "border-[var(--border-subtle)] text-[var(--fg-secondary)] hover:border-[var(--fg-primary)]"
                }`}
              >
                {id === "gemini"
                  ? "Gemini"
                  : id === "groq"
                    ? "Groq"
                    : "OpenRouter"}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
            <span className="font-mono truncate">{providerInfo.model}</span>
            <a
              href={providerInfo.freeKeyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[var(--fg-primary)] underline underline-offset-2 shrink-0"
            >
              {providerInfo.freeKeyLabel}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {/* Ephemeral API Key Field */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium">
              <KeyRound className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
              Session API Key (not saved)
            </label>
            <div className="relative flex items-center">
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={`Paste your free ${providerInfo.name} key...`}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-2 pl-3 pr-9 font-mono text-xs text-[var(--fg-primary)] outline-none focus:border-[var(--fg-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                className="absolute right-2.5 text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer"
              >
                {showKey ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="text-[11px] text-[var(--fg-muted)]">
              {providerInfo.note}
            </p>
          </div>

          {/* Drag & Drop Payslip Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilePicked(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                fileInputRef.current?.click();
              }
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? "border-[var(--fg-primary)] bg-[var(--bg-subtle)]"
                : "border-[var(--border-strong)] hover:border-[var(--fg-primary)] bg-[var(--bg-subtle)]/30"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={(e) => handleFilePicked(e.target.files?.[0])}
              className="hidden"
            />
            {selectedFile ? (
              <div className="space-y-1.5">
                <FileText
                  className="mx-auto h-6 w-6 text-[var(--fg-primary)]"
                  strokeWidth={1.5}
                />
                <p className="text-xs font-medium text-[var(--fg-primary)] truncate">
                  {selectedFile.name}
                </p>
                <p className="font-mono text-[11px] text-[var(--fg-muted)]">
                  {(selectedFile.size / 1024).toFixed(1)} KB · Click or drop to
                  replace
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Upload
                  className="mx-auto h-6 w-6 text-[var(--fg-muted)]"
                  strokeWidth={1.5}
                />
                <p className="text-xs font-medium text-[var(--fg-primary)]">
                  Drag & drop your Sri Lankan paysheet here
                </p>
                <p className="text-[11px] text-[var(--fg-muted)]">
                  PNG, JPG, WebP {providerInfo.supportsPdf ? "or PDF" : "(switch to Gemini for PDF)"} · Max 10 MB
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-[var(--fg-primary)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--fg-primary)] flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing || !selectedFile}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--fg-primary)] px-4 py-2.5 text-xs font-medium text-[var(--bg-surface)] disabled:opacity-40 transition-opacity cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Extracting Payslip...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Analyze Paysheet
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setResult(SAMPLE_LK_PAYSLIP_RESULT);
              }}
              className="rounded-lg border border-[var(--border-strong)] px-3 py-2.5 text-xs font-medium text-[var(--fg-primary)] hover:border-[var(--fg-primary)] transition-colors cursor-pointer"
            >
              Try Sample Slip
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT PANEL: EXTRACTED MAPPING & IRD PAYROLL AUDIT */}
      <div className="lg:col-span-7 space-y-5">
        {!result || !auditBreakdown ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center space-y-3">
            <FileText
              className="mx-auto h-8 w-8 text-[var(--fg-muted)]"
              strokeWidth={1.25}
            />
            <h3 className="text-sm font-medium">
              Upload a paysheet or try the sample Sri Lankan payslip
            </h3>
            <p className="mx-auto max-w-md text-xs text-[var(--fg-muted)] leading-relaxed">
              The AI analyzer extracts your Basic Salary, Fixed Allowances (EPF),
              Variable Allowances (Non-EPF), Reimbursements, and Deductions —
              then audits your employer&apos;s APIT & 8% EPF deductions against
              official IRD Table 01 rules.
            </p>
          </div>
        ) : (
          <>
            {/* Top Audit Header & Apply CTA */}
            <div className="rounded-xl border border-[var(--fg-primary)] bg-[var(--fg-primary)] p-5 text-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-75">
                  {result.isDemo ? "Sample Payslip Audit" : "AI Extracted Payslip"}{" "}
                  {result.payPeriod ? `· ${result.payPeriod}` : ""}
                </p>
                <h3 className="text-lg font-semibold tracking-tight mt-0.5">
                  {result.employerName || "Mapped Salary Breakdown"}
                </h3>
                <p className="text-xs opacity-80 mt-1 font-mono tabular-nums">
                  Gross {formatLKR(auditBreakdown.grossMonthly)} → Net{" "}
                  {formatLKR(auditBreakdown.netMonthly)} (Eff. Tax{" "}
                  {formatPercent(auditBreakdown.effectiveTaxRate)})
                </p>
              </div>
              <button
                type="button"
                onClick={handleApply}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--fg-primary)] hover:opacity-90 transition-opacity cursor-pointer"
              >
                Apply to Salary Canvas
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Automated IRD APIT & EPF Audit Check */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
                    Automated IRD & Statutory Audit
                  </p>
                  <h3 className="text-sm font-medium mt-0.5">
                    Payslip Reported vs. Official Statutory Formula
                  </h3>
                </div>
                <CheckCircle2 className="h-4 w-4 text-[var(--fg-primary)]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs tabular-nums">
                <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                  <span className="text-[10px] uppercase text-[var(--fg-muted)]">
                    APIT Tax Check
                  </span>
                  <p className="mt-1 text-sm font-semibold">
                    {formatLKR(auditBreakdown.apitMonthly)}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--fg-secondary)]">
                    {apitVariance === null
                      ? "Not shown on slip"
                      : Math.abs(apitVariance) <= 50
                        ? "Matches payslip ✓"
                        : `Slip ${apitVariance > 0 ? "over" : "under"} by ${formatLKR(Math.abs(apitVariance))}`}
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                  <span className="text-[10px] uppercase text-[var(--fg-muted)]">
                    Employee EPF (8%)
                  </span>
                  <p className="mt-1 text-sm font-semibold">
                    {formatLKR(auditBreakdown.employeeEpfMonthly)}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--fg-secondary)]">
                    {epfVariance === null
                      ? "Not shown on slip"
                      : Math.abs(epfVariance) <= 50
                        ? "Matches payslip ✓"
                        : `Slip ${epfVariance > 0 ? "over" : "under"} by ${formatLKR(Math.abs(epfVariance))}`}
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                  <span className="text-[10px] uppercase text-[var(--fg-muted)]">
                    Calculated Net Pay
                  </span>
                  <p className="mt-1 text-sm font-semibold">
                    {formatLKR(auditBreakdown.netMonthly)}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--fg-secondary)]">
                    {result.payslipReportedNet !== null
                      ? `Slip printed: ${formatLKR(result.payslipReportedNet)}`
                      : "Derived from components"}
                  </p>
                </div>
              </div>
            </section>

            {/* Mapped Component Line Items */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
                Mapped Payslip Line Items
              </p>
              <div className="divide-y divide-[var(--border-subtle)]">
                {result.lineItems.map((item, idx) => (
                  <div
                    key={`${item.label}-${idx}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-secondary)]">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="truncate text-[var(--fg-primary)] font-medium">
                        {item.label}
                      </span>
                    </div>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      {formatLKR(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
              {result.confidenceNotes && (
                <p className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--fg-muted)]">
                  Note: {result.confidenceNotes}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
