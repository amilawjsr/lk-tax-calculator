# LK Tax

See where a Sri Lankan salary goes, rupee by rupee: income tax (APIT), EPF, ETF, what a raise is really worth, what Budget 2027 would change, how Sri Lanka compares with 194 other countries, how 48 of them would tax the same pay, and what to do about it. Everything runs in the browser, in English, Sinhala and Tamil.

## How it works

One screen at a time, with no page scroll. **Tap any part of a picture to open it.** A card shows the figure, what it is made of, and how it compares. Rows with an arrow open further cards, and every card ends with stages that carry on from there. To turn the page, use the round arrows, swipe, press the arrow keys, or flick the wheel. The six chapters at the top and the grid button jump to any stage. **What does this show?** explains each picture in a sentence or two. With a mouse, hovering shows the main figure first.

**Play my story** on the first screen runs through every stage by itself. A tap stops it.

The language follows the browser at first, and one tap at the top changes it. Budget 2027 rules are under Pay details.

You can edit both ends of the dock: type what you earn, or type what you want to keep. All stages share one canvas, and the same dots fly from one picture to the next.

| Stage | Question it answers |
| --- | --- |
| Payday | How much of my pay is mine? A month of pay pours into tax, EPF and yours |
| Money map | Where does every rupee the company spends end up? |
| Tax bands | Why is my top rate not my real rate? The area of the steps is the tax |
| Your work day | Until what time each day do I work for tax? |
| Your year in days | How long do I work for tax? |
| Your next 100 | What happens to the next rupees I earn? |
| Bigger salaries | How does tax grow as pay grows? |
| Raises | What is a raise worth after tax and inflation? |
| Job or contract | What does the same money become under each contract? |
| Budget 2027 | What would the proposal give me? |
| Ten years | Will my pay buy more or less? |
| Retirement | What could EPF and ETF grow to? Assumes 9% a year from a zero balance |
| Living costs | When in the month is my life paid for? |
| World map | Which countries do better than Sri Lanka on income, price rises or tax? |
| Every country in order | Where does Sri Lanka stand among all of them? Each country is a flag, and those above the line do better |
| Side by side | Sri Lanka and any one country, face to face, with each difference in words |
| Groups | How does Sri Lanka compare with each part of the world, or with countries like it? |
| Inside a group | Who does better and who does worse, one country at a time? |
| Price history | What did 100 in 2020 become, and what will it be by 2031? |
| Tax by country | How much would each country take from the same buying power? |
| What pay buys | What does average pay there buy, in Sri Lankan rupees? Slide it up for a better-paid job |
| Best country | Which country fits, by pay, tax and prices? Pick what matters most |
| Check an offer | Is this offer better than my pay here, and what is the least to ask for? |
| All your income | Bonus, rent, interest, freelance, foreign work, dividends, gains, reliefs, and what is left to pay |
| What to do | Actions sized by yearly value, each a before and after run of the engine |
| Tax dates | What is due next? |

## Hosting

Every push to `main`, and a run once a day for fresh figures, publishes to GitHub Pages and to Cloudflare Workers. Cloudflare needs two repository secrets, and is skipped until both exist:

| Secret | Where to find it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare, My Profile, API Tokens, with the **Edit Cloudflare Workers** template |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare, Workers & Pages, on the right |

The address is `lk-tax.<your subdomain>.workers.dev`. For your own domain, add it to the Worker in Cloudflare and set the repository variable `SITE_URL` to it, so shared links show the right preview picture.

## Donations

Put a PayPal.me address or a PayPal donation link in `src/lib/support.ts`. A donate button then appears at the top on wide screens, on the last stage, and in the list of stages. While the link is empty, no button is shown.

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

### Other countries

`src/lib/world/taxes.ts` has the 2026 rules for one employee with no children. Tests hold 24 of the countries to within 3 points of the OECD's published 2025 rates at three pay levels (Switzerland and Poland within 4, because a funded pension is counted here). Most of the others follow the PwC Worldwide Tax Summaries.

**Every country** has income, prices and forecasts: the 195 economies with IMF figures. Cuba, North Korea, Syria, Eritrea, Monaco and the Vatican have none. **Tax** covers the 48 countries whose rules and average pay both have a source. The rest are shown as not known.

Groups are parts of the world, or peers of Sri Lanka: similar income (0.75 to 1.33 times Sri Lanka's), where Sri Lankans go to work, export rivals, debt crises since 2020, and popular moves. The lists are in `src/lib/world/groups.ts` and are our own choice. A group's figure is its middle country. "About the same" means too close to call.

| Figure | Source |
| --- | --- |
| Yearly prices, forecasts to 2031, buying power, income per person (GDP per person) | IMF World Economic Outlook |
| Latest month of prices | IMF consumer price data. Sri Lanka, November 2026: the Central Bank's CCPI figure, entered by hand |
| Average pay | OECD Taxing Wages 2026 for its members |
| Average pay in Vietnam, India, Pakistan, Bangladesh, Maldives, Thailand, Indonesia, Philippines, Cambodia, Nigeria, Egypt, Brazil, Cyprus, Romania | ILO average monthly earnings, 2024 or 2025. Household surveys count informal work, so office pay is often higher |
| Average pay in China, Malaysia, South Africa, Kenya, Saudi Arabia | National statistics offices, 2025 or 2026. China covers urban non-private employers, South Africa formal jobs |
| Map | Natural Earth, public domain, drawn as dots |
| Flags | `country-flag-icons` |
| Pay in Singapore and Hong Kong | Official medians, S$6,021 (2026, with employer CPF) and HK$21,200 (2025) a month |
| Pay in Qatar | Official average, QAR 12,303 a month (Q4 2025) |
| Pay in Dubai | An unofficial estimate, AED 15,234 a month. Many workers earn far less |
| Exchange rates | open.er-api.com |

`npm run data` refreshes `src/data/world.json`. It runs before each deploy and once a day. A source that fails keeps its last good figures.

- **Local taxes** are for Texas, England, Ontario, Zurich, Madrid, Milan and Shanghai. US states that tax income take several points more.
- **New arrivals:** Singapore is worked out for a foreigner on a work pass, who pays no CPF. Vietnam, Malaysia, the Philippines and Saudi Arabia also use the rules for foreign workers. Special schemes for newcomers, such as the Dutch 30% ruling, are left out.
- **Best country** scores pay, tax and expected prices, each from the worst country to the best. Visas, housing, health care and schools are not counted.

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
- `src/lib/world/` holds the other countries' taxes (`taxes.ts`), the groups (`groups.ts`) and the comparisons. Names and regions are in `src/data/places.json`, the map in `src/data/map.json`.
- `src/lib/moves.ts` ranks the actions.
- `src/components/stages.ts` picks the words and picture for each stage.
- `src/lib/i18n/` holds every word. `en.ts` sets the shape, so a line missing from `si.ts` or `ta.ts` fails the build.
- `src/components/stage/` is the dot canvas and the layouts it moves between.
- `src/components/Logo.tsx` and `src/app/icon.svg` are the logo: a coin cut by the tax steps. The app icons in `src/app` and `public` and the link preview use the same drawing.
- `src/app/globals.css` and `THEMES` in `src/components/hooks.ts` hold the ten colour themes.

## Development

```bash
npm install
npm test
npm run dev
```

## Disclaimer
Built for estimation and career planning. Always verify official payroll filings with the Inland Revenue Department (IRD) of Sri Lanka or a qualified tax advisor.
