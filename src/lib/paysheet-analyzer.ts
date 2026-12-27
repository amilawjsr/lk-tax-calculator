export type AiProviderId = "gemini" | "groq" | "openrouter";

export interface AiProviderInfo {
  id: AiProviderId;
  name: string;
  model: string;
  freeKeyUrl: string;
  supportsPdf: boolean;
}

export const AI_PROVIDERS: Record<AiProviderId, AiProviderInfo> = {
  gemini: {
    id: "gemini",
    name: "Google Gemini (Free Tier)",
    model: "gemini-2.5-flash",
    freeKeyUrl: "https://aistudio.google.com/apikey",
    supportsPdf: true,
  },
  groq: {
    id: "groq",
    name: "Groq Vision (Free Tier)",
    model: "meta-llama/llama-4-scout-17b-16e-instruct",
    freeKeyUrl: "https://console.groq.com/keys",
    supportsPdf: false,
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter (Free Models)",
    model: "google/gemini-2.0-flash-exp:free",
    freeKeyUrl: "https://openrouter.ai/keys",
    supportsPdf: false,
  },
};

export type PaysheetErrorCode = "key" | "pdf" | "empty" | "service";

/** A failure the screen can put into the reader's own language. */
export class PaysheetError extends Error {
  constructor(
    readonly code: PaysheetErrorCode,
    readonly detail = ""
  ) {
    super(detail || code);
  }
}

export interface ExtractedLineItem {
  label: string;
  amount: number;
  category:
    | "basic"
    | "fixed_epf"
    | "variable_non_epf"
    | "exempt_reimbursement"
    | "apit_tax"
    | "employee_epf"
    | "employer_contribution"
    | "other_deduction";
}

export interface PaysheetExtractionResult {
  payPeriod: string | null;
  employerName: string | null;
  basicSalary: number;
  fixedAllowances: number;
  variableAllowances: number;
  exemptReimbursements: number;
  otherDeductions: number;
  payslipReportedApit: number | null;
  payslipReportedEpf: number | null;
  payslipReportedNet: number | null;
  lineItems: ExtractedLineItem[];
  confidenceNotes: string;
  isDemo?: boolean;
}

const EXTRACTION_PROMPT = `You are a Sri Lankan payroll & Inland Revenue Department (IRD) tax specialist.
Analyze this Sri Lankan payslip / salary sheet and extract all monthly LKR figures into STRICT JSON (no markdown, no explanation outside JSON).

Sri Lankan payroll classification rules:
- basicSalary: Core Basic Salary / Basic Wage (EPF/ETF eligible & APIT taxable).
- fixedAllowances: Regular monthly fixed/living allowances that are EPF/ETF eligible (e.g. Budgetary Relief Allowance / BRA, Cost of Living Allowance / COLA, fixed monthly allowances).
- variableAllowances: Non-EPF taxable allowances (e.g. Overtime / OT, performance incentives, monthly bonus, attendance bonus, non-EPF flat allowances).
- exemptReimbursements: Tax-exempt actual receipted reimbursements (e.g. receipted fuel/travel reimbursement).
- otherDeductions: Post-tax non-statutory deductions (e.g. staff loans, welfare, medical insurance, stamp duty, festival advance). Do NOT include APIT/PAYE or Employee EPF 8% here.
- payslipReportedApit: The exact APIT / PAYE / Income Tax deducted on the payslip (or null if not shown).
- payslipReportedEpf: The exact Employee EPF (usually 8%) deducted on the payslip (or null if not shown).
- payslipReportedNet: The exact Net Pay / Take-Home Salary printed on the payslip (or null if not shown).

Return ONLY valid JSON matching this exact schema:
{
  "payPeriod": "string or null (e.g. November 2026)",
  "employerName": "string or null",
  "basicSalary": number,
  "fixedAllowances": number,
  "variableAllowances": number,
  "exemptReimbursements": number,
  "otherDeductions": number,
  "payslipReportedApit": number or null,
  "payslipReportedEpf": number or null,
  "payslipReportedNet": number or null,
  "lineItems": [
    {
      "label": "exact label from payslip",
      "amount": number,
      "category": "basic" | "fixed_epf" | "variable_non_epf" | "exempt_reimbursement" | "apit_tax" | "employee_epf" | "employer_contribution" | "other_deduction"
    }
  ],
  "confidenceNotes": "brief 1-sentence note on any assumptions or unclear items"
}`;

export const SAMPLE_LK_PAYSLIP_RESULT: PaysheetExtractionResult = {
  payPeriod: "November 2026 (Sample Payslip)",
  employerName: "Colombo Tech Solutions (Pvt) Ltd",
  basicSalary: 280_000,
  fixedAllowances: 45_000,
  variableAllowances: 75_000,
  exemptReimbursements: 15_000,
  otherDeductions: 4_500,
  payslipReportedApit: 50_000,
  payslipReportedEpf: 26_000,
  payslipReportedNet: 334_500,
  lineItems: [
    { label: "Basic Salary", amount: 280_000, category: "basic" },
    { label: "Budgetary Relief & COLA", amount: 45_000, category: "fixed_epf" },
    { label: "Performance & Tech Allowance", amount: 75_000, category: "variable_non_epf" },
    { label: "Receipted Travel Claim", amount: 15_000, category: "exempt_reimbursement" },
    { label: "APIT Tax (Table 01)", amount: 50_000, category: "apit_tax" },
    { label: "Employee EPF (8%)", amount: 26_000, category: "employee_epf" },
    { label: "Staff Welfare & Stamp Duty", amount: 4_500, category: "other_deduction" },
    { label: "Employer EPF (12%)", amount: 39_000, category: "employer_contribution" },
    { label: "Employer ETF (3%)", amount: 9_750, category: "employer_contribution" },
  ],
  confidenceNotes:
    "Sample Sri Lankan tech payslip demonstrating Basic + COLA (EPF-eligible), Non-EPF Allowance, Exempt Claim, and IRD Table 01 APIT audit.",
  isDemo: true,
};

function toSafeNumber(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val) && val >= 0) return Math.round(val);
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9.]/g, "");
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) return Math.round(parsed);
  }
  return 0;
}

function toSafeNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  return toSafeNumber(val);
}

export function parseExtractionJson(rawText: string): PaysheetExtractionResult {
  let cleaned = rawText.trim();
  // Strip markdown code fences if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }
  // Locate outermost JSON object
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  const validCategories = new Set<ExtractedLineItem["category"]>([
    "basic",
    "fixed_epf",
    "variable_non_epf",
    "exempt_reimbursement",
    "apit_tax",
    "employee_epf",
    "employer_contribution",
    "other_deduction",
  ]);

  const rawItems = Array.isArray(parsed.lineItems) ? parsed.lineItems : [];
  const lineItems: ExtractedLineItem[] = rawItems
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => {
      const cat = String(item.category ?? "variable_non_epf") as ExtractedLineItem["category"];
      return {
        label: String(item.label ?? "Line Item"),
        amount: toSafeNumber(item.amount),
        category: validCategories.has(cat) ? cat : "variable_non_epf",
      };
    });

  return {
    payPeriod: typeof parsed.payPeriod === "string" ? parsed.payPeriod : null,
    employerName: typeof parsed.employerName === "string" ? parsed.employerName : null,
    basicSalary: toSafeNumber(parsed.basicSalary),
    fixedAllowances: toSafeNumber(parsed.fixedAllowances),
    variableAllowances: toSafeNumber(parsed.variableAllowances),
    exemptReimbursements: toSafeNumber(parsed.exemptReimbursements),
    otherDeductions: toSafeNumber(parsed.otherDeductions),
    payslipReportedApit: toSafeNullableNumber(parsed.payslipReportedApit),
    payslipReportedEpf: toSafeNullableNumber(parsed.payslipReportedEpf),
    payslipReportedNet: toSafeNullableNumber(parsed.payslipReportedNet),
    lineItems,
    confidenceNotes:
      typeof parsed.confidenceNotes === "string"
        ? parsed.confidenceNotes
        : "Extracted directly from uploaded payslip.",
  };
}

export async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const commaIdx = result.indexOf(",");
      if (commaIdx === -1) {
        reject(new Error("Could not read file contents."));
        return;
      }
      resolve({
        base64: result.slice(commaIdx + 1),
        mimeType: file.type || "image/png",
      });
    };
    reader.onerror = () => reject(new Error("Failed to read payslip file."));
    reader.readAsDataURL(file);
  });
}

export async function analyzePaysheetWithAI(params: {
  file: File;
  provider: AiProviderId;
  apiKey: string;
  /** Language for the short note that comes back */
  language: string;
}): Promise<PaysheetExtractionResult> {
  const { file, provider, apiKey, language } = params;
  const prompt = `${EXTRACTION_PROMPT}\nWrite confidenceNotes in ${language}.`;
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new PaysheetError("key");
  }

  const providerInfo = AI_PROVIDERS[provider];
  if (file.type === "application/pdf" && !providerInfo.supportsPdf) {
    throw new PaysheetError("pdf");
  }

  const { base64, mimeType } = await fileToBase64(file);

  if (provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${providerInfo.model}:generateContent`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": trimmedKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new PaysheetError("service", `(${res.status}): ${errBody.slice(0, 220)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new PaysheetError("empty");
    }
    return parseExtractionJson(text);
  }

  // OpenAI-compatible vision endpoints (Groq & OpenRouter)
  const endpoint =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://openrouter.ai/api/v1/chat/completions";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${trimmedKey}`,
  };
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = typeof window !== "undefined" ? window.location.origin : "https://amilawjsr.github.io/lk-tax-calculator";
    headers["X-Title"] = "LK Tax Calculator";
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: providerInfo.model,
      temperature: 0.1,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${base64}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new PaysheetError("service", `(${res.status}): ${errBody.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new PaysheetError("empty");
  }
  return parseExtractionJson(text);
}
