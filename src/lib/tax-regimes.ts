export type TaxRegimeId = "fy_2025_2026" | "fy_2027_2028" | "foreign_service_15";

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
};

export const TAX_REGIME_LIST: TaxRegime[] = [
  TAX_REGIMES.fy_2025_2026,
  TAX_REGIMES.fy_2027_2028,
  TAX_REGIMES.foreign_service_15,
];

export const STATUTORY_RATES = {
  employeeEpf: 0.08,
  employerEpf: 0.12,
  employerEtf: 0.03,
} as const;
