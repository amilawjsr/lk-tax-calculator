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
  PaysheetError,
  analyzePaysheetWithAI,
  type AiProviderId,
  type PaysheetExtractionResult,
} from "@/lib/paysheet-analyzer";
import { useLang } from "./hooks";
import { formatLKR, formatPercent } from "@/lib/formatters";
import { calculateSalary, type SalaryInput } from "@/lib/tax-engine";

interface PaysheetScannerProps {
  salaryState: SalaryInput;
  onApplyToCalculator: (next: SalaryInput) => void;
}

export function PaysheetScanner({
  salaryState,
  onApplyToCalculator,
}: PaysheetScannerProps) {
  const { lang, d } = useLang();
  const w = d.scan;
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
      setError(w.error.type);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError(w.error.size);
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError(w.error.file);
      return;
    }
    setError(null);
    setIsAnalyzing(true);
    try {
      const extracted = await analyzePaysheetWithAI({
        file: selectedFile,
        provider,
        apiKey,
        language: { en: "English", si: "Sinhala", ta: "Tamil" }[lang],
      });
      setResult(extracted);
    } catch (err) {
      setError(
        !(err instanceof PaysheetError)
          ? w.error.other
          : err.code === "service"
            ? w.error.service(err.detail)
            : w.error[err.code]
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
    <div className="grid grid-cols-1 gap-6 items-start">
      <aside className="space-y-4">
        <div className="rounded-xl border border-ink bg-ground p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="h-4 w-4 shrink-0 mt-0.5 text-ink"
              strokeWidth={1.75}
            />
            <div className="space-y-1 text-[0.95rem]">
              <p className="text-[0.95rem] font-semibold text-ink">
                {w.safe}
              </p>
              <p className="text-soft leading-relaxed">
                {w.safeNote}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-ground p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[0.95rem] text-soft">
                {w.by}
              </p>
              <h2 className="text-[0.95rem] font-medium mt-0.5">
                {w.choose}
              </h2>
            </div>
            {(apiKey || selectedFile || result) && (
              <button
                type="button"
                onClick={handleClearSession}
                className="inline-flex items-center gap-1 rounded-md border border-mute px-2 py-1 text-[0.95rem] text-soft hover:border-ink hover:text-ink transition-colors cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                {w.clear}
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(["gemini", "groq", "openrouter"] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setProvider(id);
                  setError(null);
                }}
                className={`rounded-lg border px-2 py-2 text-center text-[0.95rem] transition-colors cursor-pointer ${
                  provider === id
                    ? "border-ink bg-ink text-ground font-medium"
                    : "border-line text-soft hover:border-ink"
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

          <div className="flex items-center justify-between text-[0.95rem] text-soft">
            <span className="truncate">{providerInfo.model}</span>
            <a
              href={providerInfo.freeKeyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-2 shrink-0"
            >
              {w.getKey}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[0.95rem] font-medium">
              <KeyRound className="h-3.5 w-3.5 text-soft" />
              {w.key}
            </label>
            <div className="relative flex items-center">
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={w.paste}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-mute bg-ground py-2 pl-3 pr-9 text-[0.95rem] text-ink outline-none focus:border-ink"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? w.hideKey : w.showKey}
                className="absolute right-2.5 text-soft hover:text-ink cursor-pointer"
              >
                {showKey ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="text-[0.95rem] text-soft">
              {w[provider]}
            </p>
          </div>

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
                ? "border-ink bg-lift"
                : "border-mute hover:border-ink bg-lift/30"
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
                  className="mx-auto h-6 w-6 text-ink"
                  strokeWidth={1.5}
                />
                <p className="text-[0.95rem] font-medium text-ink truncate">
                  {selectedFile.name}
                </p>
                <p className="text-[0.95rem] text-soft">
                  {w.replace((selectedFile.size / 1024).toFixed(0))}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Upload
                  className="mx-auto h-6 w-6 text-soft"
                  strokeWidth={1.5}
                />
                <p className="text-[0.95rem] font-medium text-ink">
                  {w.drop}
                </p>
                <p className="text-[0.95rem] text-soft">
                  {providerInfo.supportsPdf ? w.types : w.typesNoPdf}
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-ink bg-lift p-3 text-[0.95rem] text-ink flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing || !selectedFile}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-[0.95rem] font-medium text-ground disabled:opacity-40 transition-opacity cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {w.reading}
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  {w.read}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setResult(SAMPLE_LK_PAYSLIP_RESULT);
              }}
              className="rounded-lg border border-mute px-3 py-2.5 text-[0.95rem] font-medium text-ink hover:border-ink transition-colors cursor-pointer"
            >
              {w.sample}
            </button>
          </div>
        </div>
      </aside>

      <div className="space-y-5">
        {!result || !auditBreakdown ? (
          <div className="rounded-xl border border-dashed border-mute bg-ground p-10 text-center space-y-3">
            <FileText
              className="mx-auto h-8 w-8 text-soft"
              strokeWidth={1.25}
            />
            <h3 className="text-[0.95rem] font-medium">
              {w.empty}
            </h3>
            <p className="mx-auto max-w-md text-[0.95rem] text-soft leading-relaxed">
              {w.emptyNote}
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-ink bg-ink p-5 text-ground flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[0.95rem] opacity-75">
                  {result.isDemo ? w.sampleSlip : w.yourSlip}
                  {result.payPeriod && !result.isDemo ? `, ${result.payPeriod}` : ""}
                </p>
                <h3 className="text-lg font-semibold tracking-tight mt-0.5">
                  {result.employerName || w.yourSlip}
                </h3>
                <p className="text-[0.95rem] opacity-80 mt-1 tabular-nums">
                  {w.summary(
                    formatLKR(auditBreakdown.grossMonthly),
                    formatLKR(auditBreakdown.netMonthly),
                    formatPercent(auditBreakdown.effectiveTaxRate)
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={handleApply}
                className="inline-flex items-center gap-2 rounded-lg bg-ground px-4 py-2.5 text-[0.95rem] font-semibold text-ink hover:opacity-90 transition-opacity cursor-pointer"
              >
                {w.use}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <section className="rounded-xl border border-line bg-ground p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[0.95rem] text-soft">
                    {w.right}
                  </p>
                  <h3 className="text-[0.95rem] font-medium mt-0.5">
                    {w.against}
                  </h3>
                </div>
                <CheckCircle2 className="h-4 w-4 text-ink" />
              </div>

              <div className="grid grid-cols-1 gap-3 text-[0.95rem] tabular-nums">
                <div className="rounded-lg border border-line p-3">
                  <span className="text-[0.95rem] text-soft">
                    {w.incomeTax}
                  </span>
                  <p className="mt-1 text-[0.95rem] font-semibold">
                    {formatLKR(auditBreakdown.apitMonthly)}
                  </p>
                  <p className="mt-1 text-[0.95rem] text-soft">
                    {apitVariance === null
                      ? w.notShown
                      : Math.abs(apitVariance) <= 50
                        ? w.matches
                        : (apitVariance > 0 ? w.over : w.under)(formatLKR(Math.abs(apitVariance)))}
                  </p>
                </div>

                <div className="rounded-lg border border-line p-3">
                  <span className="text-[0.95rem] text-soft">
                    {w.employeeEpf}
                  </span>
                  <p className="mt-1 text-[0.95rem] font-semibold">
                    {formatLKR(auditBreakdown.employeeEpfMonthly)}
                  </p>
                  <p className="mt-1 text-[0.95rem] text-soft">
                    {epfVariance === null
                      ? w.notShown
                      : Math.abs(epfVariance) <= 50
                        ? w.matches
                        : (epfVariance > 0 ? w.over : w.under)(formatLKR(Math.abs(epfVariance)))}
                  </p>
                </div>

                <div className="rounded-lg border border-line p-3">
                  <span className="text-[0.95rem] text-soft">
                    {w.takeHome}
                  </span>
                  <p className="mt-1 text-[0.95rem] font-semibold">
                    {formatLKR(auditBreakdown.netMonthly)}
                  </p>
                  <p className="mt-1 text-[0.95rem] text-soft">
                    {result.payslipReportedNet !== null
                      ? w.printed(formatLKR(result.payslipReportedNet))
                      : w.derived}
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-line bg-ground p-5 space-y-3">
              <p className="text-[0.95rem] text-soft">
                {w.lines}
              </p>
              <div className="divide-y divide-line">
                {result.lineItems.map((item, idx) => (
                  <div
                    key={`${item.label}-${idx}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-[0.95rem]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0 rounded border border-line bg-lift px-1.5 py-0.5 text-[0.95rem] text-soft">
                        {w.cat[item.category]}
                      </span>
                      <span className="truncate text-ink font-medium">
                        {item.label}
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums shrink-0">
                      {formatLKR(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
              {result.confidenceNotes && (
                <p className="pt-2 border-t border-line text-[0.95rem] text-soft">
                  {w.note(result.isDemo ? w.sampleNote : result.confidenceNotes)}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
