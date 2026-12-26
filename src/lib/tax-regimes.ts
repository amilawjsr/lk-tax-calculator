export type TaxRegimeId =
  | "fy_2025_2026"
  | "fy_2027_2028"
  | "foreign_service_15"
  | "foreign_service_15_2027";

export interface TaxSlabDefinition {
  /** Human-readable label for the band */
  label: string;
  /** Annual width of this band in LKR; null means open-ended balance */
  annualWidth: number | null;
  /** Marginal tax rate as a decimal (e.g., 0.06 for 6%) */
  rate: number;
}

export interface TaxRegime {
  id: TaxRegimeId;
  shortName: string;
  name: string;
  effectiveFrom: string;
  authority: string;
  description: string;
  annualRelief: number;
  monthlyRelief: number;
  defaultIncludeEpfEtf: boolean;
  slabs: TaxSlabDefinition[];
}

export const TAX_REGIMES: Record<TaxRegimeId, TaxRegime> = {
  fy_2025_2026: {
    id: "fy_2025_2026",
    shortName: "FY 2025/26",
    name: "FY 2025/26 – 2026/27 (Current)",
    effectiveFrom: "April 1, 2025",
    authority: "Inland Revenue (Amendment) Act No. 02 of 2025 · APIT Table 01",
    description:
      "Active Sri Lanka personal income tax regime with LKR 1.8M annual relief (LKR 150,000/month) and progressive bands from 6% to 36%.",
    annualRelief: 1_800_000,
    monthlyRelief: 150_000,
    defaultIncludeEpfEtf: true,
    slabs: [
      { label: "Tax-Free Relief", annualWidth: 1_800_000, rate: 0 },
      { label: "First LKR 1.0M", annualWidth: 1_000_000, rate: 0.06 },
      { label: "Next LKR 500k", annualWidth: 500_000, rate: 0.18 },
      { label: "Next LKR 500k", annualWidth: 500_000, rate: 0.24 },
      { label: "Next LKR 500k", annualWidth: 500_000, rate: 0.3 },
      { label: "Balance Income", annualWidth: null, rate: 0.36 },
    ],
  },
  fy_2027_2028: {
    id: "fy_2027_2028",
    shortName: "Budget 2027",
    name: "FY 2027/28 (Budget 2027 Proposal)",
    effectiveFrom: "April 1, 2027",
    authority: "Sri Lanka Budget 2027 Proposals (Presented Nov 12, 2026)",
    description:
      "Proposed relief increase to LKR 1.95M/year (LKR 162,500/month) with a new 12% intermediate slab and wider LKR 600k bands, saving up to LKR 15,750/month.",
    annualRelief: 1_950_000,
    monthlyRelief: 162_500,
    defaultIncludeEpfEtf: true,
    slabs: [
      { label: "Tax-Free Relief", annualWidth: 1_950_000, rate: 0 },
      { label: "First LKR 850k", annualWidth: 850_000, rate: 0.06 },
      { label: "Next LKR 600k", annualWidth: 600_000, rate: 0.12 },
      { label: "Next LKR 600k", annualWidth: 600_000, rate: 0.18 },
      { label: "Next LKR 600k", annualWidth: 600_000, rate: 0.24 },
      { label: "Next LKR 600k", annualWidth: 600_000, rate: 0.3 },
      { label: "Balance Income", annualWidth: null, rate: 0.36 },
    ],
  },
  foreign_service_15: {
    id: "foreign_service_15",
    shortName: "Foreign 15%",
    name: "Foreign Service Export (15% Cap)",
    effectiveFrom: "April 1, 2025",
    authority: "Inland Revenue (Amendment) Act No. 02 of 2025 · Service Exports",
    description:
      "For foreign-currency service exports utilized outside Sri Lanka and remitted via a Sri Lankan licensed bank. Capped at 15% maximum tax rate.",
    annualRelief: 1_800_000,
    monthlyRelief: 150_000,
    defaultIncludeEpfEtf: false,
    slabs: [
      { label: "Tax-Free Relief", annualWidth: 1_800_000, rate: 0 },
      { label: "First LKR 1.0M", annualWidth: 1_000_000, rate: 0.06 },
      { label: "Balance (15% Cap)", annualWidth: null, rate: 0.15 },
    ],
  },
  // Budget 2027 did not restate the foreign-currency cap. This applies the
  // proposed relief and bands with the existing 15% ceiling carried forward.
  foreign_service_15_2027: {
    id: "foreign_service_15_2027",
    shortName: "Foreign 15% · 2027",
    name: "Foreign Service Export (15% Cap, Budget 2027 bands)",
    effectiveFrom: "April 1, 2027",
    authority: "Budget 2027 Proposals, with the existing 15% cap assumed to continue",
    description:
      "Budget 2027 relief and bands applied to foreign-currency service income, assuming the 15% ceiling stays.",
    annualRelief: 1_950_000,
    monthlyRelief: 162_500,
    defaultIncludeEpfEtf: false,
    slabs: [
      { label: "Tax-Free Relief", annualWidth: 1_950_000, rate: 0 },
      { label: "First LKR 850k", annualWidth: 850_000, rate: 0.06 },
      { label: "Next LKR 600k", annualWidth: 600_000, rate: 0.12 },
      { label: "Balance (15% Cap)", annualWidth: null, rate: 0.15 },
    ],
  },
};

export const STATUTORY_RATES = {
  employeeEpf: 0.08,
  employerEpf: 0.12,
  employerEtf: 0.03,
} as const;

/** Rates outside the salary bands. See README for sources. */
export const OTHER_RATES = {
  /** Ceiling on foreign-currency service income remitted through a Sri Lankan bank */
  foreignServiceCap: 0.15,
  /** Final tax on dividends from resident companies */
  dividend: 0.15,
  /** Capital gains for individuals, from 3 June 2026 (Act No. 11 of 2026). It was 10% before. */
  capitalGains: 0.15,
  /** A gain at or below this on an asset is left out of tax */
  capitalGainsExemptGain: 50_000,
  /** Advance tax banks hold back on interest. It is a credit, not a final tax. */
  interestAit: 0.1,
  rentWht: 0.1,
  serviceFeeWht: 0.05,
  /** Monthly rent or fee above which the payer withholds tax */
  whtMonthlyThreshold: 100_000,
  rentRelief: 0.25,
  solarReliefMax: 600_000,
  donationMax: 75_000,
  /** Interest a salary-only employee can earn without having to file */
  noReturnInterestLimit: 5_000,
} as const;
