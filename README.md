# LK Tax

See where a Sri Lankan salary goes, rupee by rupee: income tax (APIT), EPF, ETF, what a raise is really worth, what Budget 2027 would change, and what to do about it. Everything runs in the browser.

## How the page works

One salary slider drives everything. The first five stages share a single canvas where each dot is a fixed number of rupees, and the same dots rearrange as you scroll.

| Stage | Question it answers |
| --- | --- |
| Your pay | What do I keep? |
| Where it goes | How much is tax, and how much is my own EPF? |
| The bands | Why is my top rate not my real rate? Ring area is band width, and the share of red dots in a ring is its rate |
| In days | How long do I work for tax each year? |
| Employer cost | What do I cost the company? |
| The next rupee | What is a raise worth? What must I ask for to take home X? Job or contract? |
| What is coming | Budget 2027, ten years of raises against inflation, EPF growth |
| The whole year | Bonus, interest, rent, freelance, foreign clients, dividends, gains, solar and charity, and what is left to pay |
| What to do | Actions ranked by yearly value, each one a before and after run of the engine |
| Questions | Direct answers, tax dates and sources |

## Rules used

| Item | Rule |
| --- | --- |
| Personal relief, 2025/26 and 2026/27 | LKR 1,800,000 |
| Bands | 1,000,000 at 6%, then 500,000 each at 18%, 24% and 30%, balance 36% |
| Budget 2027 **proposal**, from 1 April 2027 | Relief 1,950,000. 850,000 at 6%, then 600,000 each at 12%, 18%, 24% and 30%, balance 36% |
| Foreign-currency service income | Same relief and bands, never above 15% |
| EPF and ETF | 8% employee, 12% + 3% employer, on basic and fixed allowances |
| Interest | Normal bands, with the bank's 10% as a credit |
| Rent | 25% relief, then normal bands. 10% withheld above LKR 100,000 a month |
| Local service fees | Normal bands. 5% withheld above LKR 100,000 a month |
| Dividends | 15% final |
| Capital gains | 15% from 3 June 2026 (Act No. 11 of 2026), 10% before |
| Solar relief | Up to LKR 600,000 a year |
| Approved charities | The lower of LKR 75,000 and one third of taxable income |

### Assumptions to know about

- **Mixed local and foreign income:** local income uses the relief and low bands first, and foreign income stacks on top. Published guidance describes more than one order.
- **Foreign income under Budget 2027:** assumes the 15% ceiling continues.
- **Withholding thresholds** compare the monthly average, not each payment.
- **Capital gains:** a gain of LKR 50,000 or less is left out. Other exemptions, such as listed shares or a main home, are not modelled.
- **Not modelled:** VAT and SSCL, stamp duty, non-resident tables, business losses, and valuing benefits in kind.

## Code

- `src/lib/tax-regimes.ts` holds every rate. Change the law here.
- `src/lib/tax-engine.ts` is the monthly salary engine.
- `src/lib/profile.ts` covers the full year, planning and projections.
- `src/lib/moves.ts` ranks the actions.
- `src/components/stage/` is the dot canvas and its five scenes.

## Development

```bash
npm install
npm test
npm run dev
```

## Disclaimer
Built for estimation and career planning. Always verify official payroll filings with the Inland Revenue Department (IRD) of Sri Lanka or a qualified tax advisor.
