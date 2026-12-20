import { describe, expect, it } from "vitest";
import {
  calculateSalary,
  projectCareerGrowth,
  simulateIncrement,
  solveGrossFromNet,
} from "../tax-engine";
import { projectInflationReality } from "../inflation-engine";
import { parseExtractionJson } from "../paysheet-analyzer";

describe("Sri Lanka APIT Engine — FY 2025/26 & 2026/27 (IRD Table 01)", () => {
  const calc = (basicSalary: number, includeEpfEtf = true) =>
    calculateSalary({
      basicSalary,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf,
      regimeId: "fy_2025_2026",
    });

  it("applies zero APIT at or below LKR 150,000/month", () => {
    const res = calc(150_000);
    expect(res.apitMonthly).toBe(0);
    expect(res.employeeEpfMonthly).toBe(12_000);
    expect(res.employerEpfMonthly).toBe(18_000);
    expect(res.employerEtfMonthly).toBe(4_500);
    expect(res.netMonthly).toBe(138_000);
    expect(res.totalCtcMonthly).toBe(172_500);
  });

  it("matches IRD Table 01 exact monthly APIT reference points", () => {
    expect(Math.round(calc(200_000).apitMonthly)).toBe(3_000);
    expect(Math.round(calc(250_000).apitMonthly)).toBe(8_000);
    expect(Math.round(calc(300_000).apitMonthly)).toBe(18_500);
    expect(Math.round(calc(400_000).apitMonthly)).toBe(50_000);
    expect(Math.round(calc(500_000).apitMonthly)).toBe(86_000);
  });

  it("handles Basic + Fixed EPF-eligible vs Non-EPF Taxable Allowances vs Exempt Reimbursements", () => {
    const res = calculateSalary({
      basicSalary: 200_000,
      fixedAllowances: 50_000, // EPF-eligible
      variableAllowances: 50_000, // Non-EPF but APIT taxable
      exemptReimbursements: 20_000, // Neither EPF nor APIT
      otherDeductions: 5_000,
      includeEpfEtf: true,
      regimeId: "fy_2025_2026",
    });

    expect(res.grossMonthly).toBe(320_000);
    expect(res.taxableMonthly).toBe(300_000);
    expect(res.epfEligibleBaseMonthly).toBe(250_000);
    expect(Math.round(res.apitMonthly)).toBe(18_500); // APIT on 300k
    expect(res.employeeEpfMonthly).toBe(20_000); // 8% of 250k
    expect(res.employerEpfMonthly).toBe(30_000); // 12% of 250k
    expect(res.employerEtfMonthly).toBe(7_500); // 3% of 250k
    expect(Math.round(res.netMonthly)).toBe(320_000 - 18_500 - 20_000 - 5_000);
  });
});

describe("Sri Lanka Budget 2027 Proposal (FY 2027/28)", () => {
  it("applies LKR 162,500 monthly relief and saves LKR 15,750/month at top bracket", () => {
    const current500k = calculateSalary({
      basicSalary: 500_000,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: true,
      regimeId: "fy_2025_2026",
    });

    const budget2027_500k = calculateSalary({
      basicSalary: 500_000,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: true,
      regimeId: "fy_2027_2028",
    });

    const savings = current500k.apitMonthly - budget2027_500k.apitMonthly;
    expect(Math.round(savings)).toBe(15_750);
  });
});

describe("Foreign Service Export (15% Cap)", () => {
  it("caps tax at 15% above LKR 233,333.33/month", () => {
    const res = calculateSalary({
      basicSalary: 500_000,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: false,
      regimeId: "foreign_service_15",
    });
    // First 150k: 0, next 83,333.33 @ 6% = 5,000, balance 266,666.67 @ 15% = 40,000 => 45,000
    expect(Math.round(res.apitMonthly)).toBe(45_000);
    expect(res.marginalTaxRate).toBe(0.15);
  });
});

describe("Reverse Net-to-Gross Solver", () => {
  it("accurately recovers required Gross Salary for a desired Net Salary", () => {
    const targetNet = 400_000;
    const solved = solveGrossFromNet({
      targetNetMonthly: targetNet,
      epfEligibleRatio: 1,
      includeEpfEtf: true,
      regimeId: "fy_2025_2026",
    });

    expect(Math.abs(solved.breakdown.netMonthly - targetNet)).toBeLessThan(2);
    expect(solved.requiredGrossMonthly).toBeGreaterThan(targetNet);
  });
});

describe("Increment / Job Change Simulator & Career Projection", () => {
  it("computes incremental tax bite and keep rate accurately", () => {
    const current = calculateSalary({
      basicSalary: 400_000,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: true,
      regimeId: "fy_2025_2026",
    });
    const proposed = calculateSalary({
      basicSalary: 500_000,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: true,
      regimeId: "fy_2025_2026",
    });

    const sim = simulateIncrement(current, proposed);
    expect(sim.grossDeltaMonthly).toBe(100_000);
    expect(Math.round(sim.apitDeltaMonthly)).toBe(36_000); // 36% marginal slab
    expect(Math.round(sim.employeeEpfDeltaMonthly)).toBe(8_000); // 8% EPF
    expect(Math.round(sim.netDeltaMonthly)).toBe(56_000); // 56% kept
    expect(sim.incrementalKeepRate).toBeCloseTo(0.56, 3);
  });

  it("projects multi-year career growth and EPF/ETF corpus", () => {
    const projection = projectCareerGrowth({
      startingGrossMonthly: 350_000,
      epfEligibleRatio: 1,
      annualIncrementPercent: 10,
      jobSwitchYear: 3,
      jobSwitchBumpPercent: 30,
      epfAnnualReturnPercent: 10,
      years: 5,
      includeEpfEtf: true,
      regimeId: "fy_2025_2026",
    });

    expect(projection).toHaveLength(5);
    expect(projection[2].isJobSwitch).toBe(true);
    expect(projection[4].grossMonthly).toBeGreaterThan(projection[0].grossMonthly);
    expect(projection[4].cumulativeRetirementCorpus).toBeGreaterThan(0);
  });
});

describe("Sri Lanka Inflation Reality & Financial Wisdom Engine", () => {
  it("calculates break-even gross raise higher than headline inflation due to APIT + EPF drag", () => {
    const report = projectInflationReality({
      salaryState: {
        basicSalary: 400_000,
        fixedAllowances: 0,
        variableAllowances: 0,
        exemptReimbursements: 0,
        otherDeductions: 0,
        includeEpfEtf: true,
        regimeId: "fy_2025_2026",
      },
      monthlyExpenses: 250_000,
      inflationRatePercent: 9.4,
      plannedIncrementPercent: 5,
      jobSwitchBumpPercent: 30,
      years: 7,
    });

    // At 36% marginal APIT + 8% EPF, keeping pace with 9.4% inflation requires > 12% gross raise
    expect(report.breakEvenGrossRaisePercent).toBeGreaterThan(9.4);
    expect(report.stagnantDeficitYear).not.toBeNull();
    expect(report.stagnantRealPowerLostPercent).toBeGreaterThan(30);
    expect(report.points).toHaveLength(7);
  });
});

describe("AI Paysheet JSON Extractor", () => {
  it("parses markdown-fenced JSON with formatted LKR strings safely", () => {
    const raw =
      '```json\n{"basicSalary":"250,000","fixedAllowances":30000,"variableAllowances":20000,"exemptReimbursements":0,"otherDeductions":2500,"payslipReportedApit":18500,"payslipReportedEpf":22400,"payslipReportedNet":256600,"lineItems":[{"label":"Basic","amount":"250,000","category":"basic"}]}\n```';
    const parsed = parseExtractionJson(raw);
    expect(parsed.basicSalary).toBe(250_000);
    expect(parsed.fixedAllowances).toBe(30_000);
    expect(parsed.payslipReportedApit).toBe(18_500);
    expect(parsed.lineItems).toHaveLength(1);
  });
});
