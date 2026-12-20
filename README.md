# LK Tax Calculator

A minimalist, monochrome visual salary & personal income tax (APIT) calculator for Sri Lanka — built for clarity, instant scenario modeling, and career planning.

## Tax Policies Supported

### 1. FY 2025/26 – 2026/27 (Active · IRD Table 01)
Governed by the **Inland Revenue (Amendment) Act No. 02 of 2025** (effective April 1, 2025):
- **Personal Relief:** LKR 1,800,000 / year (**LKR 150,000 / month**)
- **Progressive Slabs (on taxable income above relief):**
  - First LKR 1,000,000/yr (LKR 83,333.33/mo): **6%**
  - Next LKR 500,000/yr (LKR 41,666.67/mo): **18%**
  - Next LKR 500,000/yr (LKR 41,666.67/mo): **24%**
  - Next LKR 500,000/yr (LKR 41,666.67/mo): **30%**
  - Balance (> LKR 4,300,000/yr or > LKR 358,333.33/mo): **36%**

### 2. FY 2027/28 (Budget 2027 Proposal)
Presented November 12, 2026 (effective April 1, 2027):
- **Personal Relief:** LKR 1,950,000 / year (**LKR 162,500 / month**)
- **Progressive Slabs (with new 12% intermediate band):**
  - First LKR 850,000/yr: **6%** · Next LKR 600,000: **12%** · Next LKR 600,000: **18%** · Next LKR 600,000: **24%** · Next LKR 600,000: **30%** · Balance: **36%**
  - Saves up to **LKR 15,750/month** compared to FY 2025/26.

### 3. Foreign Service Export (15% Cap)
For foreign-currency service exports utilized outside Sri Lanka and remitted through a Sri Lankan licensed commercial bank:
- **Personal Relief:** LKR 1,800,000 / year
- First LKR 1,000,000 @ **6%**, Balance capped at **15%**.

### 4. Statutory EPF & ETF
- **Employee EPF:** 8% of EPF-eligible earnings (Basic Salary + Fixed/Living Allowances)
- **Employer EPF:** 12% of EPF-eligible earnings (employer cost, adds to CTC)
- **Employer ETF:** 3% of EPF-eligible earnings (employer cost, adds to CTC)
- Non-EPF taxable allowances (OT, incentives, bonuses) are included in APIT but excluded from EPF/ETF.

## Features
- **Salary Canvas:** Quick Gross or Detailed Component composer (Basic, Fixed Allowances, Variable/Non-EPF Allowances, Tax-Exempt Reimbursements, Other Deductions).
- **Reverse Net → Gross Solver:** Enter your desired bank take-home to compute the exact Gross Salary to negotiate.
- **Visualizations:** Proportional Money Flow Canvas, Progressive Tax Slab Waterfall, and Interactive Effective vs. Marginal Tax Curve.
- **Raise & Job Change Simulator:** Compare current vs. new offer by `% raise`, `new gross`, or `+net goal`, with exact marginal tax bite & raise keep-rate.
- **Career Growth Projector:** 3–10 year salary, tax drag, planned job switch, and compounded EPF/ETF retirement corpus projector.

## Development

```bash
npm install
npm test
npm run dev
```

## Disclaimer
Built for estimation and career planning. Always verify official payroll filings with the Inland Revenue Department (IRD) of Sri Lanka or a qualified tax advisor.
