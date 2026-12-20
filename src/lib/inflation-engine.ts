import {
  calculateSalary,
  solveGrossFromNet,
  type SalaryInput,
} from "./tax-engine";

export interface InflationPreset {
  label: string;
  rate: number;
  note: string;
}

export const SRI_LANKA_INFLATION_PRESETS: InflationPreset[] = [
  { label: "5.0% CBSL Target", rate: 5.0, note: "CBSL medium-term CCPI target" },
  { label: "6.1% Core CCPI", rate: 6.1, note: "Sri Lanka Core CCPI (Nov 2026)" },
  { label: "9.4% Headline", rate: 9.4, note: "Sri Lanka Headline CCPI (Nov 2026)" },
  { label: "12.0% Stress", rate: 12.0, note: "High urban lifestyle inflation" },
];

export interface LivingCostPreset {
  label: string;
  amount: number;
  description: string;
}

export const SRI_LANKA_LIVING_PRESETS: LivingCostPreset[] = [
  { label: "Single · Suburban", amount: 120_000, description: "Shared/suburban living" },
  { label: "Single · Colombo", amount: 195_000, description: "Urban apartment & commute" },
  { label: "Couple · Colombo", amount: 310_000, description: "Two-person urban household" },
  { label: "Family of 4", amount: 480_000, description: "Household + schooling" },
];

export type FinancialVerdictStatus =
  | "thriving"
  | "stable_watch"
  | "inflation_squeeze"
  | "financial_strain";

export interface InflationYearPoint {
  year: number;
  label: string;
  /** Living expenses inflated to this year's nominal LKR */
  inflatedExpensesMonthly: number;
  /** Scenario A: 0% raise */
  stagnantNominalNet: number;
  stagnantRealNet: number;
  stagnantSurplusNominal: number;
  /** Scenario B: User's planned annual increment % */
  plannedNominalGross: number;
  plannedNominalNet: number;
  plannedRealNet: number;
  plannedSurplusNominal: number;
  /** Scenario C: Planned increment + Job Switch (+30% in Yr 3) */
  growthNominalNet: number;
  growthRealNet: number;
  growthSurplusNominal: number;
}

export interface FinancialWisdomItem {
  title: string;
  detail: string;
  metric: string;
}

export interface InflationRealityReport {
  currentGrossMonthly: number;
  currentNetMonthly: number;
  currentExpensesMonthly: number;
  currentMonthlySurplus: number;
  currentSavingsRate: number;
  inflationRatePercent: number;
  /** Exact Gross % raise needed next year just to keep the same real Net Take-Home */
  breakEvenGrossRaisePercent: number;
  breakEvenGrossMonthly: number;
  /** Real purchasing power lost over the horizon if salary stays at 0% raise */
  stagnantRealPowerLostPercent: number;
  stagnantFinalRealNet: number;
  /** First year where inflating living costs exceed static Net Take-Home (null if never within horizon) */
  stagnantDeficitYear: number | null;
  /** First year where inflating living costs exceed planned-increment Net Take-Home */
  plannedDeficitYear: number | null;
  /** Real net gain/loss % at end of horizon under planned increment */
  plannedRealChangePercent: number;
  /** Real net gain/loss % at end of horizon under job switch strategy */
  growthRealChangePercent: number;
  verdictStatus: FinancialVerdictStatus;
  verdictHeadline: string;
  verdictSummary: string;
  wisdom: FinancialWisdomItem[];
  points: InflationYearPoint[];
}

export interface InflationRealityInput {
  salaryState: SalaryInput;
  monthlyExpenses: number;
  inflationRatePercent: number;
  plannedIncrementPercent: number;
  jobSwitchBumpPercent: number;
  years: number;
}

export function projectInflationReality(
  input: InflationRealityInput
): InflationRealityReport {
  const years = Math.max(3, Math.min(12, Math.round(input.years)));
  const inflation = Math.max(0, input.inflationRatePercent) / 100;
  const plannedInc = Math.max(0, input.plannedIncrementPercent) / 100;
  const switchBump = Math.max(0, input.jobSwitchBumpPercent) / 100;
  const baseExpenses = Math.max(0, input.monthlyExpenses);

  const current = calculateSalary(input.salaryState);
  const epfRatio =
    current.taxableMonthly > 0
      ? Math.min(
          1,
          Math.max(
            0,
            (input.salaryState.basicSalary + input.salaryState.fixedAllowances) /
              current.taxableMonthly
          )
        )
      : 1;

  // Calculate exact break-even gross raise to preserve real Net Take-Home after 1 year of inflation
  const targetRealBreakEvenNet = current.netMonthly * (1 + inflation);
  const solvedBreakEven = solveGrossFromNet({
    targetNetMonthly: targetRealBreakEvenNet,
    epfEligibleRatio: epfRatio,
    exemptReimbursements: input.salaryState.exemptReimbursements,
    otherDeductions: input.salaryState.otherDeductions,
    includeEpfEtf: input.salaryState.includeEpfEtf,
    employeeEpfRate: input.salaryState.employeeEpfRate,
    employerEpfRate: input.salaryState.employerEpfRate,
    employerEtfRate: input.salaryState.employerEtfRate,
    regimeId: input.salaryState.regimeId,
  });

  const breakEvenGrossMonthly = solvedBreakEven.requiredGrossMonthly;
  const breakEvenGrossRaisePercent =
    current.grossMonthly > 0
      ? ((breakEvenGrossMonthly - current.grossMonthly) / current.grossMonthly) *
        100
      : 0;

  const evalGross = (gross: number) => {
    const taxable = Math.max(0, gross - input.salaryState.exemptReimbursements);
    return calculateSalary({
      ...input.salaryState,
      basicSalary: Math.round(taxable * epfRatio),
      fixedAllowances: 0,
      variableAllowances: Math.round(taxable * (1 - epfRatio)),
    });
  };

  const points: InflationYearPoint[] = [];
  let plannedGross = current.grossMonthly;
  let growthGross = current.grossMonthly;
  let stagnantDeficitYear: number | null = null;
  let plannedDeficitYear: number | null = null;

  for (let y = 1; y <= years; y++) {
    if (y > 1) {
      plannedGross = plannedGross * (1 + plannedInc);
      growthGross = growthGross * (1 + (y === 3 ? switchBump : plannedInc));
    }

    const discountFactor = Math.pow(1 + inflation, y - 1);
    const inflatedExpensesMonthly = baseExpenses * discountFactor;

    const plannedCalc = evalGross(plannedGross);
    const growthCalc = evalGross(growthGross);

    const stagnantNominalNet = current.netMonthly;
    const stagnantRealNet = stagnantNominalNet / discountFactor;
    const stagnantSurplusNominal = stagnantNominalNet - inflatedExpensesMonthly;

    const plannedNominalNet = plannedCalc.netMonthly;
    const plannedRealNet = plannedNominalNet / discountFactor;
    const plannedSurplusNominal = plannedNominalNet - inflatedExpensesMonthly;

    const growthNominalNet = growthCalc.netMonthly;
    const growthRealNet = growthNominalNet / discountFactor;
    const growthSurplusNominal = growthNominalNet - inflatedExpensesMonthly;

    if (stagnantDeficitYear === null && stagnantSurplusNominal < 0) {
      stagnantDeficitYear = y;
    }
    if (plannedDeficitYear === null && plannedSurplusNominal < 0) {
      plannedDeficitYear = y;
    }

    points.push({
      year: y,
      label: `Yr ${y}`,
      inflatedExpensesMonthly,
      stagnantNominalNet,
      stagnantRealNet,
      stagnantSurplusNominal,
      plannedNominalGross: plannedCalc.grossMonthly,
      plannedNominalNet,
      plannedRealNet,
      plannedSurplusNominal,
      growthNominalNet,
      growthRealNet,
      growthSurplusNominal,
    });
  }

  const last = points[points.length - 1];
  const currentMonthlySurplus = current.netMonthly - baseExpenses;
  const currentSavingsRate =
    current.netMonthly > 0 ? currentMonthlySurplus / current.netMonthly : 0;

  const stagnantRealPowerLostPercent =
    current.netMonthly > 0
      ? ((current.netMonthly - last.stagnantRealNet) / current.netMonthly) * 100
      : 0;

  const plannedRealChangePercent =
    current.netMonthly > 0
      ? ((last.plannedRealNet - current.netMonthly) / current.netMonthly) * 100
      : 0;

  const growthRealChangePercent =
    current.netMonthly > 0
      ? ((last.growthRealNet - current.netMonthly) / current.netMonthly) * 100
      : 0;

  // Verdict & Wisdom Generation
  let verdictStatus: FinancialVerdictStatus;
  let verdictHeadline: string;
  let verdictSummary: string;

  if (currentMonthlySurplus < 0) {
    verdictStatus = "financial_strain";
    verdictHeadline = "Immediate Deficit — Salary Below Living Costs";
    verdictSummary = `Your current monthly take-home is short of your living expenses by LKR ${Math.round(Math.abs(currentMonthlySurplus)).toLocaleString("en-LK")}/mo. Without an immediate income jump or expense cut, inflation will compound this shortfall every year.`;
  } else if (
    currentSavingsRate < 0.15 ||
    (plannedDeficitYear !== null && plannedDeficitYear <= years)
  ) {
    verdictStatus = "inflation_squeeze";
    verdictHeadline = "Inflation Danger Zone — High Risk Without Growth";
    verdictSummary =
      plannedDeficitYear !== null
        ? `At ${input.inflationRatePercent.toFixed(1)}% inflation, your expenses will overtake your net salary by Year ${plannedDeficitYear} unless you negotiate raises above ${breakEvenGrossRaisePercent.toFixed(1)}%/yr or make a strategic job switch.`
        : `Your current savings margin (${(currentSavingsRate * 100).toFixed(1)}%) is thin against ${input.inflationRatePercent.toFixed(1)}% Sri Lankan inflation. Even a small cost shock will push you into deficit.`;
  } else if (
    input.plannedIncrementPercent < breakEvenGrossRaisePercent ||
    stagnantDeficitYear !== null
  ) {
    verdictStatus = "stable_watch";
    verdictHeadline = "Workable Today — Vulnerable to Stagnation";
    verdictSummary = `Your salary covers today's lifestyle with a ${(currentSavingsRate * 100).toFixed(1)}% surplus, but staying stagnant (0% raise) destroys ${stagnantRealPowerLostPercent.toFixed(0)}% of your purchasing power over ${years} years${stagnantDeficitYear ? ` and triggers a monthly deficit by Year ${stagnantDeficitYear}` : ""}.`;
  } else {
    verdictStatus = "thriving";
    verdictHeadline = "Resilient Salary — Outpacing Sri Lanka Inflation";
    verdictSummary = `You maintain a strong ${(currentSavingsRate * 100).toFixed(1)}% savings rate today and your planned ${input.plannedIncrementPercent}% annual growth beats both APIT bracket creep and ${input.inflationRatePercent.toFixed(1)}% inflation.`;
  }

  const wisdom: FinancialWisdomItem[] = [
    {
      title: "The Tax + Inflation Break-Even Rule",
      metric: `+${breakEvenGrossRaisePercent.toFixed(1)}% Gross / yr`,
      detail: `Because APIT (${Math.round(current.marginalTaxRate * 100)}% marginal) and EPF take a bite out of every raise, you need at least a +${breakEvenGrossRaisePercent.toFixed(1)}% gross raise just to keep your exact same lifestyle at ${input.inflationRatePercent.toFixed(1)}% inflation.`,
    },
    {
      title: "Cost of Standing Still (0% Raise)",
      metric: `-${stagnantRealPowerLostPercent.toFixed(0)}% Real Power`,
      detail: stagnantDeficitYear
        ? `If your salary doesn't grow, your take-home shrinks to LKR ${Math.round(last.stagnantRealNet).toLocaleString("en-LK")} in today's rupees by Year ${years} — and your living costs cross above your salary in Year ${stagnantDeficitYear}.`
        : `Even without hitting deficit, staying flat silently cuts your real purchasing power to LKR ${Math.round(last.stagnantRealNet).toLocaleString("en-LK")}/mo in today's money by Year ${years}.`,
    },
    {
      title: "Planned Increment Reality Check",
      metric: `${plannedRealChangePercent >= 0 ? "+" : ""}${plannedRealChangePercent.toFixed(1)}% Real (${years}Y)`,
      detail:
        plannedRealChangePercent >= 0
          ? `A ${input.plannedIncrementPercent}% annual increment beats inflation and expands your real purchasing power by ${plannedRealChangePercent.toFixed(1)}% over ${years} years.`
          : `A ${input.plannedIncrementPercent}% annual increment is BELOW your ${breakEvenGrossRaisePercent.toFixed(1)}% break-even rate — you would still lose ${Math.abs(plannedRealChangePercent).toFixed(1)}% real purchasing power over ${years} years.`,
    },
    {
      title: "Job Change Leverage",
      metric: `${growthRealChangePercent >= 0 ? "+" : ""}${growthRealChangePercent.toFixed(1)}% Real (${years}Y)`,
      detail: `A single +${input.jobSwitchBumpPercent}% job switch in Year 3 lifts your Year ${years} real purchasing power to LKR ${Math.round(last.growthRealNet).toLocaleString("en-LK")}/mo in today's money — the fastest lever to outrun Sri Lankan inflation.`,
    },
  ];

  return {
    currentGrossMonthly: current.grossMonthly,
    currentNetMonthly: current.netMonthly,
    currentExpensesMonthly: baseExpenses,
    currentMonthlySurplus,
    currentSavingsRate,
    inflationRatePercent: input.inflationRatePercent,
    breakEvenGrossRaisePercent,
    breakEvenGrossMonthly,
    stagnantRealPowerLostPercent,
    stagnantFinalRealNet: last.stagnantRealNet,
    stagnantDeficitYear,
    plannedDeficitYear,
    plannedRealChangePercent,
    growthRealChangePercent,
    verdictStatus,
    verdictHeadline,
    verdictSummary,
    wisdom,
    points,
  };
}
