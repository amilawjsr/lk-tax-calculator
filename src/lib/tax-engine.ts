import {
  STATUTORY_RATES,
  TAX_REGIMES,
  type TaxRegime,
  type TaxRegimeId,
} from "./tax-regimes";

export interface SalaryInput {
  /** Monthly Basic Salary (EPF/ETF eligible & APIT taxable) */
  basicSalary: number;
  /** Monthly Fixed / Living Allowances e.g. COLA, Budgetary Relief (EPF/ETF eligible & APIT taxable) */
  fixedAllowances: number;
  /** Monthly Non-EPF Taxable Allowances e.g. OT, incentives, monthly-averaged bonus (APIT taxable, excluded from EPF/ETF) */
  variableAllowances: number;
  /** Monthly Tax-Exempt Reimbursements e.g. receipted travel/expenses (excluded from APIT and EPF/ETF) */
  exemptReimbursements: number;
  /** Other monthly post-tax deductions (loans, welfare, insurance) */
  otherDeductions: number;
  /** Whether EPF & ETF apply */
  includeEpfEtf: boolean;
  /** Employee EPF rate (default 0.08 = 8%) */
  employeeEpfRate?: number;
  /** Employer EPF rate (default 0.12 = 12%) */
  employerEpfRate?: number;
  /** Employer ETF rate (default 0.03 = 3%) */
  employerEtfRate?: number;
  /** Active Sri Lanka tax regime */
  regimeId: TaxRegimeId;
}

export interface SlabBreakdown {
  index: number;
  label: string;
  rate: number;
  monthlyFrom: number;
  monthlyTo: number | null;
  annualFrom: number;
  annualTo: number | null;
  monthlyBandWidth: number | null;
  /** Portion of the user's monthly taxable income that falls into this slab */
  monthlyTaxableInSlab: number;
  /** Monthly APIT charged inside this slab */
  monthlyTax: number;
  /** Annual APIT charged inside this slab */
  annualTax: number;
  /** Fill ratio 0..1 of this slab (for open-ended top slab, 1 if active else 0) */
  fillRatio: number;
  /** Whether the user's income reaches into this slab */
  isActive: boolean;
  /** Whether this is the user's highest (marginal) slab */
  isMarginal: boolean;
}

export interface NextSlabInfo {
  nextRate: number;
  monthlyHeadroom: number;
  annualHeadroom: number;
  nextThresholdMonthly: number;
}

export interface SalaryBreakdown {
  regime: TaxRegime;
  input: Required<SalaryInput>;

  // Core Monthly Totals
  grossMonthly: number;
  taxableMonthly: number;
  epfEligibleBaseMonthly: number;
  apitMonthly: number;
  employeeEpfMonthly: number;
  otherDeductionsMonthly: number;
  totalDeductionsMonthly: number;
  netMonthly: number;

  // Employer Statutory Contributions & CTC
  employerEpfMonthly: number;
  employerEtfMonthly: number;
  totalEmployerContributionsMonthly: number;
  totalRetirementSavingsMonthly: number;
  totalCtcMonthly: number;

  // Annualized Totals
  grossAnnual: number;
  taxableAnnual: number;
  apitAnnual: number;
  employeeEpfAnnual: number;
  totalDeductionsAnnual: number;
  netAnnual: number;
  employerEpfAnnual: number;
  employerEtfAnnual: number;
  totalRetirementSavingsAnnual: number;
  totalCtcAnnual: number;

  // Rates & Diagnostics
  effectiveTaxRate: number;
  effectiveDeductionRate: number;
  takeHomeRatio: number;
  marginalTaxRate: number;
  nextSlab: NextSlabInfo | null;
  slabs: SlabBreakdown[];
}

export interface ReverseSolveInput {
  targetNetMonthly: number;
  /** Fraction of taxable gross that is EPF-eligible (0..1), e.g. 1.0 = 100% basic+fixed, 0.75 = 75% basic+fixed / 25% non-EPF allowances */
  epfEligibleRatio: number;
  exemptReimbursements?: number;
  otherDeductions?: number;
  includeEpfEtf: boolean;
  employeeEpfRate?: number;
  employerEpfRate?: number;
  employerEtfRate?: number;
  regimeId: TaxRegimeId;
}

export interface ReverseSolveResult {
  targetNetMonthly: number;
  requiredGrossMonthly: number;
  requiredBasicMonthly: number;
  requiredVariableAllowancesMonthly: number;
  breakdown: SalaryBreakdown;
}

export interface IncrementComparison {
  current: SalaryBreakdown;
  proposed: SalaryBreakdown;
  grossDeltaMonthly: number;
  grossDeltaPercent: number;
  netDeltaMonthly: number;
  netDeltaPercent: number;
  apitDeltaMonthly: number;
  employeeEpfDeltaMonthly: number;
  retirementDeltaMonthly: number;
  ctcDeltaMonthly: number;
  /** Fraction of the gross raise consumed by APIT (deltaApit / deltaGross) */
  incrementalTaxRate: number;
  /** Fraction of the gross raise consumed by APIT + Employee EPF */
  incrementalDeductionRate: number;
  /** Fraction of the gross raise kept as take-home net cash */
  incrementalKeepRate: number;
  annualNetGain: number;
  annualRetirementGain: number;
  bracketJumped: boolean;
}

export interface CareerProjectionYear {
  year: number;
  label: string;
  isJobSwitch: boolean;
  grossMonthly: number;
  netMonthly: number;
  apitMonthly: number;
  effectiveTaxRate: number;
  marginalTaxRate: number;
  annualNet: number;
  annualTax: number;
  annualRetirementAdded: number;
  cumulativeNet: number;
  cumulativeTax: number;
  cumulativeRetirementCorpus: number;
}

export interface CareerProjectionInput {
  startingGrossMonthly: number;
  epfEligibleRatio: number;
  annualIncrementPercent: number;
  jobSwitchYear: number | null;
  jobSwitchBumpPercent: number;
  epfAnnualReturnPercent: number;
  years: number;
  includeEpfEtf: boolean;
  regimeId: TaxRegimeId;
}

function clampNonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function calculateSlabs(
  taxableAnnualRaw: number,
  regime: TaxRegime
): {
  apitAnnual: number;
  marginalTaxRate: number;
  nextSlab: NextSlabInfo | null;
  slabs: SlabBreakdown[];
} {
  const taxableAnnual = clampNonNegative(taxableAnnualRaw);
  let remaining = taxableAnnual;
  let cumulativeFrom = 0;
  let apitAnnual = 0;

  const slabs: SlabBreakdown[] = [];
  let marginalIndex = 0;

  for (let i = 0; i < regime.slabs.length; i++) {
    const def = regime.slabs[i];
    const annualFrom = cumulativeFrom;
    const annualTo = def.annualWidth === null ? null : annualFrom + def.annualWidth;
    const monthlyFrom = annualFrom / 12;
    const monthlyTo = annualTo === null ? null : annualTo / 12;
    const monthlyBandWidth = def.annualWidth === null ? null : def.annualWidth / 12;

    const taxableInSlabAnnual =
      def.annualWidth === null
        ? Math.max(0, remaining)
        : Math.max(0, Math.min(remaining, def.annualWidth));

    const annualTax = taxableInSlabAnnual * def.rate;
    apitAnnual += annualTax;
    remaining = Math.max(0, remaining - taxableInSlabAnnual);

    const isActive = taxableInSlabAnnual > 0 || (i === 0 && taxableAnnual === 0);
    if (taxableInSlabAnnual > 0) {
      marginalIndex = i;
    }

    const fillRatio =
      def.annualWidth === null
        ? taxableInSlabAnnual > 0
          ? 1
          : 0
        : def.annualWidth > 0
          ? Math.min(1, taxableInSlabAnnual / def.annualWidth)
          : 0;

    slabs.push({
      index: i,
      label: def.label,
      rate: def.rate,
      monthlyFrom,
      monthlyTo,
      annualFrom,
      annualTo,
      monthlyBandWidth,
      monthlyTaxableInSlab: taxableInSlabAnnual / 12,
      monthlyTax: annualTax / 12,
      annualTax,
      fillRatio,
      isActive,
      isMarginal: false,
    });

    if (def.annualWidth !== null) {
      cumulativeFrom += def.annualWidth;
    }
  }

  // If taxableAnnual sits exactly on a slab boundary (e.g. 1,800,000), the next rupee enters the next slab
  let marginalRateIndex = marginalIndex;
  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    if (s.annualTo === null || taxableAnnual < s.annualTo) {
      marginalRateIndex = i;
      break;
    }
  }

  if (slabs[marginalIndex]) {
    slabs[marginalIndex].isMarginal = true;
  }

  const marginalTaxRate = slabs[marginalRateIndex]?.rate ?? 0;

  // Next slab threshold above current taxableAnnual
  let nextSlab: NextSlabInfo | null = null;
  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    if (s.annualTo !== null && taxableAnnual < s.annualTo && slabs[i + 1]) {
      const annualHeadroom = s.annualTo - taxableAnnual;
      nextSlab = {
        nextRate: slabs[i + 1].rate,
        annualHeadroom,
        monthlyHeadroom: annualHeadroom / 12,
        nextThresholdMonthly: s.annualTo / 12,
      };
      break;
    }
  }

  return { apitAnnual, marginalTaxRate, nextSlab, slabs };
}

export function calculateSalary(rawInput: SalaryInput): SalaryBreakdown {
  const regime = TAX_REGIMES[rawInput.regimeId];
  const input: Required<SalaryInput> = {
    basicSalary: clampNonNegative(rawInput.basicSalary),
    fixedAllowances: clampNonNegative(rawInput.fixedAllowances),
    variableAllowances: clampNonNegative(rawInput.variableAllowances),
    exemptReimbursements: clampNonNegative(rawInput.exemptReimbursements),
    otherDeductions: clampNonNegative(rawInput.otherDeductions),
    includeEpfEtf: rawInput.includeEpfEtf,
    employeeEpfRate: rawInput.employeeEpfRate ?? STATUTORY_RATES.employeeEpf,
    employerEpfRate: rawInput.employerEpfRate ?? STATUTORY_RATES.employerEpf,
    employerEtfRate: rawInput.employerEtfRate ?? STATUTORY_RATES.employerEtf,
    regimeId: rawInput.regimeId,
  };

  const grossMonthly =
    input.basicSalary +
    input.fixedAllowances +
    input.variableAllowances +
    input.exemptReimbursements;

  const taxableMonthly =
    input.basicSalary + input.fixedAllowances + input.variableAllowances;

  const epfEligibleBaseMonthly = input.includeEpfEtf
    ? input.basicSalary + input.fixedAllowances
    : 0;

  const employeeEpfMonthly = epfEligibleBaseMonthly * input.employeeEpfRate;
  const employerEpfMonthly = epfEligibleBaseMonthly * input.employerEpfRate;
  const employerEtfMonthly = epfEligibleBaseMonthly * input.employerEtfRate;

  const { apitAnnual, marginalTaxRate, nextSlab, slabs } = calculateSlabs(
    taxableMonthly * 12,
    regime
  );
  const apitMonthly = apitAnnual / 12;

  const totalDeductionsMonthly =
    apitMonthly + employeeEpfMonthly + input.otherDeductions;
  const netMonthly = Math.max(0, grossMonthly - totalDeductionsMonthly);

  const totalEmployerContributionsMonthly = employerEpfMonthly + employerEtfMonthly;
  const totalRetirementSavingsMonthly =
    employeeEpfMonthly + employerEpfMonthly + employerEtfMonthly;
  const totalCtcMonthly = grossMonthly + totalEmployerContributionsMonthly;

  const effectiveTaxRate = grossMonthly > 0 ? apitMonthly / grossMonthly : 0;
  const effectiveDeductionRate =
    grossMonthly > 0 ? totalDeductionsMonthly / grossMonthly : 0;
  const takeHomeRatio = grossMonthly > 0 ? netMonthly / grossMonthly : 0;

  return {
    regime,
    input,
    grossMonthly,
    taxableMonthly,
    epfEligibleBaseMonthly,
    apitMonthly,
    employeeEpfMonthly,
    otherDeductionsMonthly: input.otherDeductions,
    totalDeductionsMonthly,
    netMonthly,
    employerEpfMonthly,
    employerEtfMonthly,
    totalEmployerContributionsMonthly,
    totalRetirementSavingsMonthly,
    totalCtcMonthly,
    grossAnnual: grossMonthly * 12,
    taxableAnnual: taxableMonthly * 12,
    apitAnnual,
    employeeEpfAnnual: employeeEpfMonthly * 12,
    totalDeductionsAnnual: totalDeductionsMonthly * 12,
    netAnnual: netMonthly * 12,
    employerEpfAnnual: employerEpfMonthly * 12,
    employerEtfAnnual: employerEtfMonthly * 12,
    totalRetirementSavingsAnnual: totalRetirementSavingsMonthly * 12,
    totalCtcAnnual: totalCtcMonthly * 12,
    effectiveTaxRate,
    effectiveDeductionRate,
    takeHomeRatio,
    marginalTaxRate,
    nextSlab,
    slabs,
  };
}

/**
 * Solves for the exact Gross Monthly Salary required to achieve a target Net Monthly take-home.
 * Because Net(Gross) is strictly monotonic (slope >= 0.56 even at 36% APIT + 8% EPF),
 * binary search converges to sub-rupee precision in 60 iterations.
 */
export function solveGrossFromNet(params: ReverseSolveInput): ReverseSolveResult {
  const targetNet = clampNonNegative(params.targetNetMonthly);
  const ratio = Math.min(1, Math.max(0, params.epfEligibleRatio));
  const exemptReimbursements = clampNonNegative(params.exemptReimbursements ?? 0);
  const otherDeductions = clampNonNegative(params.otherDeductions ?? 0);

  const evalTaxableGross = (taxableGross: number): SalaryBreakdown => {
    const basicSalary = taxableGross * ratio;
    const variableAllowances = taxableGross * (1 - ratio);
    return calculateSalary({
      basicSalary,
      fixedAllowances: 0,
      variableAllowances,
      exemptReimbursements,
      otherDeductions,
      includeEpfEtf: params.includeEpfEtf,
      employeeEpfRate: params.employeeEpfRate,
      employerEpfRate: params.employerEpfRate,
      employerEtfRate: params.employerEtfRate,
      regimeId: params.regimeId,
    });
  };

  // If exempt reimbursements alone already meet or exceed target net + other deductions
  if (exemptReimbursements - otherDeductions >= targetNet) {
    const breakdown = evalTaxableGross(0);
    return {
      targetNetMonthly: targetNet,
      requiredGrossMonthly: breakdown.grossMonthly,
      requiredBasicMonthly: 0,
      requiredVariableAllowancesMonthly: 0,
      breakdown,
    };
  }

  let low = 0;
  let high = Math.max(targetNet * 2.5 + otherDeductions * 2.5, 100_000);
  while (evalTaxableGross(high).netMonthly < targetNet) {
    high *= 2;
    if (high > 1e11) break;
  }

  for (let i = 0; i < 64; i++) {
    const mid = (low + high) / 2;
    const res = evalTaxableGross(mid);
    if (res.netMonthly < targetNet) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const requiredTaxable = Math.round((low + high) / 2);
  const breakdown = evalTaxableGross(requiredTaxable);

  return {
    targetNetMonthly: targetNet,
    requiredGrossMonthly: breakdown.grossMonthly,
    requiredBasicMonthly: breakdown.input.basicSalary,
    requiredVariableAllowancesMonthly: breakdown.input.variableAllowances,
    breakdown,
  };
}

export function simulateIncrement(
  current: SalaryBreakdown,
  proposed: SalaryBreakdown
): IncrementComparison {
  const grossDeltaMonthly = proposed.grossMonthly - current.grossMonthly;
  const grossDeltaPercent =
    current.grossMonthly > 0 ? grossDeltaMonthly / current.grossMonthly : 0;

  const netDeltaMonthly = proposed.netMonthly - current.netMonthly;
  const netDeltaPercent =
    current.netMonthly > 0 ? netDeltaMonthly / current.netMonthly : 0;

  const apitDeltaMonthly = proposed.apitMonthly - current.apitMonthly;
  const employeeEpfDeltaMonthly =
    proposed.employeeEpfMonthly - current.employeeEpfMonthly;
  const retirementDeltaMonthly =
    proposed.totalRetirementSavingsMonthly - current.totalRetirementSavingsMonthly;
  const ctcDeltaMonthly = proposed.totalCtcMonthly - current.totalCtcMonthly;

  const incrementalTaxRate =
    grossDeltaMonthly !== 0 ? apitDeltaMonthly / grossDeltaMonthly : 0;
  const incrementalDeductionRate =
    grossDeltaMonthly !== 0
      ? (apitDeltaMonthly + employeeEpfDeltaMonthly) / grossDeltaMonthly
      : 0;
  const incrementalKeepRate =
    grossDeltaMonthly !== 0 ? netDeltaMonthly / grossDeltaMonthly : 0;

  return {
    current,
    proposed,
    grossDeltaMonthly,
    grossDeltaPercent,
    netDeltaMonthly,
    netDeltaPercent,
    apitDeltaMonthly,
    employeeEpfDeltaMonthly,
    retirementDeltaMonthly,
    ctcDeltaMonthly,
    incrementalTaxRate,
    incrementalDeductionRate,
    incrementalKeepRate,
    annualNetGain: netDeltaMonthly * 12,
    annualRetirementGain: retirementDeltaMonthly * 12,
    bracketJumped: proposed.marginalTaxRate > current.marginalTaxRate,
  };
}

export function projectCareerGrowth(
  params: CareerProjectionInput
): CareerProjectionYear[] {
  const years = Math.max(1, Math.min(15, Math.round(params.years)));
  const ratio = Math.min(1, Math.max(0, params.epfEligibleRatio));
  const annualRate = params.annualIncrementPercent / 100;
  const switchBump = params.jobSwitchBumpPercent / 100;
  const epfReturn = params.epfAnnualReturnPercent / 100;

  const result: CareerProjectionYear[] = [];
  let currentGross = clampNonNegative(params.startingGrossMonthly);
  let cumulativeNet = 0;
  let cumulativeTax = 0;
  let cumulativeRetirementCorpus = 0;

  for (let y = 1; y <= years; y++) {
    const isJobSwitch = params.jobSwitchYear === y;
    if (y > 1) {
      currentGross = currentGross * (1 + (isJobSwitch ? switchBump : annualRate));
    }

    const breakdown = calculateSalary({
      basicSalary: currentGross * ratio,
      fixedAllowances: 0,
      variableAllowances: currentGross * (1 - ratio),
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: params.includeEpfEtf,
      regimeId: params.regimeId,
    });

    cumulativeNet += breakdown.netAnnual;
    cumulativeTax += breakdown.apitAnnual;
    // Compound prior corpus + mid-year contribution
    cumulativeRetirementCorpus =
      cumulativeRetirementCorpus * (1 + epfReturn) +
      breakdown.totalRetirementSavingsAnnual * (1 + epfReturn / 2);

    result.push({
      year: y,
      label: `Year ${y}`,
      isJobSwitch,
      grossMonthly: breakdown.grossMonthly,
      netMonthly: breakdown.netMonthly,
      apitMonthly: breakdown.apitMonthly,
      effectiveTaxRate: breakdown.effectiveTaxRate,
      marginalTaxRate: breakdown.marginalTaxRate,
      annualNet: breakdown.netAnnual,
      annualTax: breakdown.apitAnnual,
      annualRetirementAdded: breakdown.totalRetirementSavingsAnnual,
      cumulativeNet,
      cumulativeTax,
      cumulativeRetirementCorpus,
    });
  }

  return result;
}

/**
 * Generates curve data points for Effective vs Marginal Tax Rate visualization
 */
export function generateTaxCurvePoints(
  regimeId: TaxRegimeId,
  maxGrossMonthly: number = 1_200_000,
  steps: number = 60
): Array<{
  grossMonthly: number;
  apitMonthly: number;
  effectiveRate: number;
  marginalRate: number;
  netMonthlyNoEpf: number;
}> {
  const points = [];
  const stepSize = maxGrossMonthly / steps;
  for (let i = 0; i <= steps; i++) {
    const gross = Math.round(i * stepSize);
    const b = calculateSalary({
      basicSalary: gross,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: false,
      regimeId,
    });
    points.push({
      grossMonthly: gross,
      apitMonthly: b.apitMonthly,
      effectiveRate: b.effectiveTaxRate,
      marginalRate: b.marginalTaxRate,
      netMonthlyNoEpf: b.netMonthly,
    });
  }
  return points;
}
