# LK Tax

A map of your money in Sri Lanka: income tax, EPF and ETF, VAT in the things you buy, taxes on what you bring in from abroad, and what is left. Every part compares with other countries: 194 for income and prices, 48 for full tax rules. Everything runs in the browser, in English, Sinhala and Tamil.

## Getting around

It opens on a **river of your money**. A month of pay comes in at the top. Tax, EPF and each of your costs flow away from it, and what is left comes out at the end. A wider stream is more money.

Tap a stream to change it. The river answers at once. **Add expenses** opens a board of pictures: leasing, vehicle, housing and personal loans, cards, rent, food, fuel and more, as many as needed. A loan can be worked out from what is still owed, the rate and the time left, with a fixed rate that turns into a floating one. Until they are changed the costs are examples, and the page says so.

The first visit asks two things: what you earn, and what you came to see. Both can be skipped. The **undo** arrow, or Ctrl+Z, takes back any change made in the visit.

**My plan** puts every income, saving, loan and cost on one page and carries them 5, 10, 15 and 20 years forward, after tax, interest and rising prices. It then compares the same life in a job, on a contract, with foreign clients, and in other countries (`src/lib/future.ts`).

**Three futures.** Nobody knows the next ten years, so the plan shows a range. "Badly" is raises 3 points lower, prices 3 points higher and EPF 1 point lower. "Well" is raises 2 points higher, prices 2 points lower and EPF 1 point higher. These gaps are our own choice, not a forecast.

**Two plans.** Any set of numbers can be saved as a plan, two at a time, and put next to the numbers in use (`src/lib/saved.ts`). They stay on the device.

What the plan assumes: Budget 2027 becomes law next year, tax steps stay where they are, EPF earns 9%, money short in a year is owed without interest, and homes and vehicles are not counted.

## The story in six pages

The green button on each page leads through **My future**, from "is this pay enough" to "what should I do":

1. **If nothing changes:** what today's pay buys in 5, 10, 15 and 20 years with no raise, and the year it stops covering your costs.
2. **Years ahead:** the same with your raises, savings and loans.
3. **Prices abroad:** what 100 rupees of rent, food or travel here costs there. This is buying power (PPP).
4. **Pay you need abroad:** the lowest legal, average and usual pay there, next to the pay that covers your life, buys what you buy now, and beats staying. An offer can be typed in.
5. **Life in other countries:** what is left there after 5 to 20 years.
6. **Stay, switch or move?** Staying without raises, staying with them, a better paid job here, and moving, side by side, with the raise here that would match moving.

The sums are in `src/lib/moving.ts`. No Sri Lankan figures exist for how much a new job adds, so that raise starts at 20% and has a slider. A move is called better only by the money left. Visas, flights, schooling and being far from family are not counted, and the page says so.

**Life in other countries** is worked out year by year in each country's own money, for 5, 10, 15 or 20 years:

- **Pay** is the usual pay there for your kind of work, which you can change. It is guessed from your salary to begin with, but never as a manager.
- **Costs** are priced one by one: rent by what homes cost there, food by food, travel by transport. Whoever pays no rent here still needs a home there, so one is added. No one is taken to live on less than 40% of what average pay leaves, about where rich countries draw their poverty lines.
- **Tax** is that country's own, on pay and on bank interest. Tax steps there rise with prices.
- **Prices** follow the IMF's forecast for that country year by year to 2031, then stay at the last rate.
- **Pay growth** past prices is the IMF's forecast of output per person, held between 0 and 3% a year, plus whatever your own raises add to Sri Lanka's.
- **Savings** earn what banks there pay now, held between 2% below and 3% above prices. Where there is no recent rate, they only keep up with prices.
- **Retirement money** abroad counts only where a newcomer has their own compulsory account: Australia, Hong Kong, Malaysia, Indonesia, India, Nigeria, Kenya, China and Switzerland. It is taken to grow past prices as EPF does. State pensions, voluntary plans and the Gulf's leaving pay are left out.
- **Loans, family support and rent in Sri Lanka** stay in rupees. The exchange rate moves with the gap between the two countries' prices.
- **When pay does not cover the life**, the view says how much is missing a month. It never shows a growing debt.

The cost of moving, visas and children's schooling there are not included. These are long-range estimates, not promises.

Pay, costs and the plan are kept on the device and never sent anywhere.

**PDF report** turns the same numbers and pictures into five A4 pages: the month, the tax and whether to file a return, the next steps and gratuity, three futures at 5 to 20 years, and one other country with who taxes the pay there. A browser check fails if a page runs past its bottom. The pages show on screen first. The file is made on the device, in the language in use.

**Help** explains the page that is open, and every word used, such as PPP, EPF or inflation, with your own numbers. It can be searched. A short guide shows the gestures on the first visit, and Help opens it again.

| To do this | Do this |
| --- | --- |
| Go deeper | Tap a stream and choose **See inside**, or pick a room at the top. Any part of a picture can be tapped |
| Understand a picture | The play button walks through it one part at a time |
| Zoom | Pinch, turn the wheel, or use the + and − buttons. Drag to move around. Zooming into a stream opens it |
| Go back or forward | The arrows at the top, the browser's own buttons, or the phone's back gesture |
| Go up | Zoom out, or press Escape. **Map** always returns to the start |
| See the next view | Swipe, arrow keys, or **Next** |
| Compare with a country | **Compare**, then a flag. It works from any view |
| Find anything | **Find**, or `/`. Every view is listed as the question it answers |
| Change your figures | Type or slide **Earn** or **Keep**, on any view. **My numbers** has the details |

| Room | Views |
| --- | --- |
| Your pay | Payday, bigger salaries, raises, job or contract, which way of working, all your income |
| Income tax | Tax bands, your year in days, Budget 2027 |
| My future | The six pages above |
| Savings | Leaving a job and gratuity, retirement (assumes 9% a year from a zero balance. EPF paid 10.75% for 2025), EPF against prices |
| Spending | Living costs, tax on shopping, buying from abroad, all your taxes |
| Hidden truths | What reaches you of the next 100 your company spends, your pay under every tax law since 2018, tax that grows with no new law, one pay or two, days of work behind a purchase |
| Other countries | Tax if you work abroad, side by side, tax by country, world map, world ranking, groups, country by country, price history |
| The tax system | Is it a good deal, where tax comes from |
| What to do | Best steps by yearly value, do I file a return, tax dates |

## Privacy and visitors

Nobody's data is stored. Pay, costs, the plan, language and colours stay in the browser, and **About and privacy** has a button that erases them. There are no accounts, cookies, ads or trackers. The page carries a security policy (`src/lib/policy.ts`), so the browser blocks any address that is not on its short list.

Visitors are counted by [Abacus](https://github.com/JasonLovesDoggo/abacus), a free public counter. Each browser adds one, once, and sends nothing else. The count began with version 1.0.0. If the service is down, the number is not shown and everything else works. A number nobody touches for six months is deleted by the service. After a few pages the site asks once whether it was useful. The answer adds one to a public tally of the same service, with nothing about who gave it. Read a tally at `https://abacus.jasoncameron.dev/get/lk-tax-calculator/useful-yes`, or `useful-no`, `useful-wrong`, `useful-hard`, `useful-missing` and `useful-broken`. A tally that has had no answer yet does not exist.

For written messages without a GitHub account, make a form that does not ask for an email and put its link in `FEEDBACK_LINK` in `src/lib/support.ts`.

To use another counter, change `src/lib/visitors.ts`.

## Hosting

Every push to `main`, and a run once a day for fresh figures, publishes to GitHub Pages.

**When something needs you.** The daily run opens one GitHub issue, "LK Tax needs a look", if a data source fails, if the tax rules were last checked over 45 days ago, or if a rule ends within 14 days. It closes by itself.

**Without the internet.** The build writes `sw.js`, which keeps a copy of the site in the browser. It holds only the site's own files.

**Size.** `scripts/after-build.mjs` stops a build whose first page grows past its limit. Screens and languages load when they are first opened.

### Moving to your own domain

1. In the repository, open **Settings, Pages** and enter the domain. Point its DNS at GitHub as the page explains.
2. In **Settings, Secrets and variables, Actions, Variables**, add `SITE_URL`, for example `https://lktax.example`.
3. Run **Deploy to GitHub Pages** again.

Links, the sitemap, the report, sharing pictures and the counter all follow `SITE_URL`. GitHub sends old links to the new address. Figures kept in a browser belong to the old address, so visitors enter their pay once more.

## Checks

| Command | What it does |
| --- | --- |
| `npm test` | Tax sums, sources and wording in three languages |
| `npm run build` then `npm run smoke` | Opens every view in a real browser, in three languages, from a small phone to a desktop, with pay from 1 to 999,999,999. Fails on errors, cut-off words, sideways scrolling, blocked requests and accessibility faults |

Both run on every pull request.

## Donations

Put a PayPal.me address or a PayPal donation link in `src/lib/support.ts`. A donate button then appears at the top and on the tax dates view. While the link is empty, no button is shown.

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
| Gratuity | Half a month of basic pay and fixed allowances for each full year, from five years, where the employer has 15 or more workers. Tax: first 10 million free, next 10 million 6%, the rest 12% |
| Who files a return | Anyone with income the company did not tax. Someone whose only income is one salary taxed by the company need not, unless Inland Revenue asks |
| Working abroad | Not a tax resident here during a contract of at least a year with an unrelated foreign employer (Act No. 11 of 2026). Work online from here for a foreign client is taxed here, never above 15% |
| Approved charities | The lower of LKR 75,000 and one third of taxable income |

### Hidden truths

| Item | Rule or source |
| --- | --- |
| Earlier tax laws | Inland Revenue Act No. 24 of 2017 and its changes, for pay from a job. 2018 to 2019: 1,200,000 free, then 600,000 each at 4, 8, 12, 16 and 20%, balance 24%. From 1 January 2020: 3,000,000 free, then 3,000,000 each at 6 and 12%, balance 18%. From 1 January 2023: 1,200,000 free, then 500,000 each at 6 to 30%, balance 36% |
| The same pay in another year | Today's pay divided by the IMF's yearly average price rises since then |
| EPF interest | 9% for 2021 and 2022, 13% for 2023, 11% for 2024, 10.75% for 2025. Add each new year to `EPF_PAID` in `src/lib/truths.ts`. A test fails when one is missing |
| Working days | 240 a year |

### VAT, imports and the state's money

| Item | Rule or source |
| --- | --- |
| VAT | 18%, already inside prices. Each cost says if none, some or all of it carries VAT. "Some" counts as half. The starting levels are a guide and can be changed |
| Goods from abroad | Sri Lanka Customs, National Imports Tariff Guide 2026, updated 3 November 2026. The extra 50% on vehicle duty stops after 31 December 2026, as Gazette 2501/88 says. Update `carSurcharge` in `src/lib/rules.ts` if it is extended. New goods at the general rate, with duty, cess, port levy, excise, VAT and SSCL in the guide's own order |
| Where tax comes from | Ministry of Finance figures as a share of the economy in 2025 (provisional), against 7.3 in 2022. The report does not split 1.4 of the 15.4 |
| VAT, health, school and import duty in other countries | `src/data/state.json`: PwC Worldwide Tax Summaries for VAT (139 countries), World Bank for the rest, each at its latest year. US import duty is left out because it has changed too much since |
| Is it a good deal | What a country takes from your pay against what its government spends on health and schools |

Other countries' figures for tax in shopping use the main VAT rate on the same share of spending.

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
| What a salary buys | World Bank buying power for household spending, moved to this year by the two countries' prices. Until version 1.2 it was the price of everything a country produces, which made Singapore look a fifth cheaper than it is |
| Prices of food, homes, transport, phones and leisure | World Bank International Comparison Program, 2021 |
| Pay by kind of work | ILO earnings by occupation, newest survey. Where that survey and our average cover different workers, halfway between the two. Japan, New Zealand and China have none, so the usual pattern of the others stands in. Hong Kong's is from 2016, Canada's 2014 and Dubai's 2009 |
| Lowest legal pay | ILO, mostly 2024. Newer official figures for Sri Lanka, Australia, New Zealand, the UK, Canada (federal) and Japan (average of its prefectures). Left out where it is not a monthly figure for the whole country, such as Indonesia |
| Pensions and help without work | ILO: how many people get them. OECD: how much of their pay a pension replaces, and the age it starts. Years needed before a pension: the pension offices of the US, UK, Australia, Canada, New Zealand, Germany, Japan and South Korea |
| Bank interest | OECD three-month rates, newest month. Elsewhere World Bank deposit rates since 2023. The dollar's rate for Dubai and Saudi Arabia |
| Tax on interest, compulsory retirement accounts | PwC Worldwide Tax Summaries, December 2026 |
| Average pay in China, Malaysia, South Africa, Kenya, Saudi Arabia | National statistics offices, 2025 or 2026. China covers urban non-private employers, South Africa formal jobs |
| Map | Natural Earth, public domain, drawn as dots on a globe |
| Flags | `country-flag-icons` |
| Pay in Singapore and Hong Kong | Official medians, S$5,146 (2026, S$6,021 less the employer's CPF, which newcomers do not get) and HK$21,200 (2025) a month |
| Pay in Qatar | Official average, QAR 12,303 a month (Q4 2025) |
| Pay in Dubai | ILO, AED 7,451 a month in the 2009 survey, raised by prices since. No newer official average has been found |
| Pay older than this year | Raised by the prices since |
| Exchange rates | open.er-api.com |

`npm run data` refreshes `src/data/world.json`. It runs before each deploy and once a day. A source that fails keeps its last good figures.

- **Local taxes** are for England, Ontario, Zurich, Madrid, Milan and Shanghai. In the United States you choose the state.
- **US states:** California is the default. It is the largest state, and [one in five Sri Lankan Americans lives there](https://www.pewresearch.org/race-and-ethnicity/fact-sheet/asian-americans-sri-lankans-in-the-u-s/). New York City, Texas and New Jersey have the next largest communities. Florida, Washington, Illinois and Massachusetts add more states with no tax on pay and with one flat rate. `src/lib/world/states.ts` has each state's 2026 income tax, payroll charges and sales tax, from the tax offices of California and New York and the Tax Foundation. Average pay and prices are for the whole country, so an expensive state buys less than shown.
- **Estimated in the state rules:** where California's personal credit starts to fade (about 260,800) and where Massachusetts' extra 4% starts (about 1,107,750).
- **New arrivals:** Singapore is worked out for a foreigner on a work pass, who pays no CPF. Vietnam, Malaysia, the Philippines and Saudi Arabia also use the rules for foreign workers. Special schemes for newcomers, such as the Dutch 30% ruling, are left out.
- **Official exchange rates:** in Sudan, Yemen and Zimbabwe the official rate is far from the one people get, so prices and pay needed there are not shown.
- **Dollar figures:** Liberia's and Somalia's figures are published in US dollars, so they are shown in dollars.

### Assumptions to know about

- **Mixed local and foreign income:** local income uses the relief and low bands first, and foreign income stacks on top. Published guidance describes more than one order.
- **Foreign income under Budget 2027:** assumes the 15% ceiling continues.
- **Withholding thresholds** compare the monthly average, not each payment.
- **Capital gains:** a gain of LKR 50,000 or less is left out. Other exemptions, such as listed shares or a main home, are not modelled.
- **Not modelled:** reduced VAT rates, SSCL inside local prices, fuel tax, stamp duty, non-resident tables, business losses, and valuing benefits in kind.

## Code

- `src/lib/rules.ts` holds every Sri Lankan rule with its first and last day and its source. **Change the law here**, by adding a line under the old one. **About** in the app lists them all.
- `src/lib/tax-regimes.ts` turns those rules into tax tables.
- `src/lib/leaving.ts`, `filing.ts` and `border.ts` are gratuity, who files, and tax when working abroad.
- `src/lib/tax-engine.ts` is the monthly salary engine.
- `src/lib/profile.ts` covers the full year, planning and projections.
- `src/lib/world/` holds the other countries' taxes (`taxes.ts`), the groups (`groups.ts`) and the comparisons. Names and regions are in `src/data/places.json`, the land on the globe in `src/data/globe.json`.
- `src/lib/spending.ts` holds VAT, import taxes and where the state's money comes from.
- `src/lib/moves.ts` ranks the actions.
- `src/components/views/` picks the words and picture for each view, one file per subject. `ROOMS` in `shared.ts` groups them.
- `src/components/undo.ts` holds the pay and choices, and the way back.
- `src/lib/i18n/` holds every word. `en.ts` sets the shape, so a line missing from `si.ts` or `ta.ts` fails the build.
- `src/components/stage/` is the dot canvas, and `scenes/` the layouts it moves between.
- `src/components/Logo.tsx` and `src/app/icon.svg` are the logo: a coin cut by the tax steps. The app icons in `src/app` and `public` and the link preview use the same drawing.
- `src/app/globals.css` and `THEMES` in `src/components/hooks.ts` hold the twelve colour themes.

## Development

```bash
npm install
npm test
npm run dev
```

## Talking to users

`docs/user-talks.md` is a short script for five talks.

## Licence

[MIT](LICENSE). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Disclaimer
Built for estimation and career planning. Always verify official payroll filings with the Inland Revenue Department (IRD) of Sri Lanka or a qualified tax advisor.
