/**
 * What an employee pays in each country, for 2026 (or 2026/27).
 *
 * One person, no children, aged about 35, new to the country and paid a salary.
 * `tax` is income tax at every level of government. `social` is what comes off
 * pay for pensions, health and unemployment cover. All amounts are yearly, in
 * local money. Figures that vary by town use the place named in `where`. A country
 * is listed only when both its rules and its average pay have a source.
 */

import { bands, INF, over, upTo, type Band, type Cut } from "./bands";
import { US_STATES, usState, type UsStateId } from "./states";

export type { Cut } from "./bands";

/** Federal tax and social security, then the state's own. */
export const usCut = (g: number, state: UsStateId): Cut => {
  const own = US_STATES[state].cut(g);
  return { tax: usTax(g) + own.tax, social: usSocial(g) + own.social };
};
const us = (g: number) => usCut(g, usState());
const usTax = (g: number) =>
  bands(over(g, 16_100), [[12_400, 0.1], [50_400, 0.12], [105_700, 0.22], [201_775, 0.24], [256_225, 0.32], [640_600, 0.35], [INF, 0.37]]);
const usSocial = (g: number) => upTo(g, 184_500) * 0.062 + g * 0.0145 + over(g, 200_000) * 0.009;

const gb = (g: number): Cut => {
  const allowance = Math.max(0, 12_570 - over(g, 100_000) / 2);
  return {
    tax: bands(over(g, allowance), [[37_700, 0.2], [125_140, 0.4], [INF, 0.45]]),
    social: over(upTo(g, 50_270), 12_570) * 0.08 + over(g, 50_270) * 0.02,
  };
};

const au = (g: number): Cut => {
  const income = over(g, 1_000);
  const offset = income <= 37_500 ? 700 : income <= 45_000 ? 700 - (income - 37_500) * 0.05 : Math.max(0, 325 - (income - 45_000) * 0.015);
  const tax = bands(income, [[18_200, 0], [45_000, 0.15], [135_000, 0.3], [190_000, 0.37], [INF, 0.45]]);
  return { tax: over(tax, offset), social: Math.min(income * 0.02, over(income, 28_011) * 0.1) };
};

const nz = (g: number): Cut => ({
  tax: bands(g, [[15_600, 0.105], [53_500, 0.175], [78_100, 0.3], [180_000, 0.33], [INF, 0.39]]),
  social: upTo(g, 156_641) * 0.0175,
});

const ca = (g: number): Cut => {
  const pension = over(upTo(g, 74_600), 3_500);
  const cpp = pension * 0.0595;
  const cpp2 = over(upTo(g, 85_000), 74_600) * 0.04;
  const ei = upTo(g, 68_900) * 0.0163;
  const taxable = over(g, pension * 0.01 + cpp2);
  const credit = pension * 0.0495 + ei;
  const basic = 16_452 - (16_452 - 14_829) * Math.min(1, over(taxable, 181_440) / (258_482 - 181_440));
  const federal = over(
    bands(taxable, [[58_523, 0.14], [117_045, 0.205], [181_440, 0.26], [258_482, 0.29], [INF, 0.33]]),
    (basic + credit + upTo(g, 1_501)) * 0.14
  );
  const plain = over(
    bands(taxable, [[53_891, 0.0505], [107_785, 0.0915], [150_000, 0.1116], [220_000, 0.1216], [INF, 0.1316]]),
    (12_989 + credit) * 0.0505
  );
  const surtax = over(plain, 5_818) * 0.2 + over(plain, 7_446) * 0.36;
  const health = taxable <= 20_000 ? 0 : taxable <= 36_000 ? Math.min(300, (taxable - 20_000) * 0.06)
    : taxable <= 48_000 ? Math.min(450, 300 + (taxable - 36_000) * 0.06)
    : taxable <= 72_000 ? Math.min(600, 450 + (taxable - 48_000) * 0.25)
    : taxable <= 200_000 ? Math.min(750, 600 + (taxable - 72_000) * 0.25)
    : Math.min(900, 750 + (taxable - 200_000) * 0.25);
  return { tax: federal + plain + surtax + health, social: cpp + cpp2 + ei };
};

const ie = (g: number): Cut => ({
  tax:
    over(bands(g, [[44_000, 0.2], [INF, 0.4]]), 4_000) +
    (g <= 13_000 ? 0 : bands(g, [[12_012, 0.005], [28_700, 0.02], [70_044, 0.03], [INF, 0.08]])),
  // 4.2% until 30 September, 4.35% after
  social: g <= 352 * 52 ? 0 : g * 0.042375,
});

const de = (g: number): Cut => {
  const health = upTo(g, 69_750);
  const pension = upTo(g, 101_400);
  const social = health * (0.0875 + 0.024) + pension * (0.093 + 0.013);
  const x = Math.floor(over(g, 1_230 + 36 + pension * 0.093 + health * (0.0845 + 0.024)));
  const y = (x - 12_348) / 10_000;
  const z = (x - 17_799) / 10_000;
  const income =
    x <= 12_348 ? 0
    : x <= 17_799 ? (914.51 * y + 1_400) * y
    : x <= 69_878 ? (173.1 * z + 2_397) * z + 1_034.87
    : x <= 277_825 ? 0.42 * x - 11_135.63
    : 0.45 * x - 19_470.38;
  const solidarity = Math.min(income * 0.055, over(income, 20_350) * 0.119);
  return { tax: income + solidarity, social };
};

const nl = (g: number): Cut => {
  const general = Math.max(0, 3_115 - over(g, 29_736) * 0.06398);
  const work = Math.max(
    0,
    upTo(g, 11_965) * 0.08324 + over(upTo(g, 25_845), 11_965) * 0.31009 + over(upTo(g, 45_592), 25_845) * 0.0195 - over(g, 45_592) * 0.0651
  );
  // The first band holds 27.65 points of state pension, care and survivors' cover
  const gross = bands(g, [[38_883, 0.3575], [78_426, 0.3756], [INF, 0.495]]);
  const net = over(gross, general + work);
  const share = gross > 0 ? (upTo(g, 38_883) * 0.2765) / gross : 0;
  return { tax: net * (1 - share), social: net * share };
};

const fr = (g: number): Cut => {
  const cap = 48_060;
  const low = upTo(g, cap);
  const high = over(upTo(g, cap * 8), cap);
  const base = upTo(g, cap * 4) * 0.9825 + over(g, cap * 4);
  const own = low * 0.069 + g * 0.004 + low * 0.0401 + high * 0.0972 + (g > cap ? upTo(g, cap * 8) * 0.0014 : 0);
  const social = own + base * 0.097;
  const pay = g - own - base * 0.068;
  const taxable = pay - Math.min(14_555, pay * 0.1);
  const tax = bands(taxable, [[11_600, 0], [29_579, 0.11], [84_577, 0.3], [181_917, 0.41], [INF, 0.45]]);
  return { tax: over(tax, Math.max(0, 897 - tax * 0.4525)), social };
};

const es = (g: number): Cut => {
  // Pay above the cap has carried a small solidarity charge since 2025
  const social = upTo(g, 61_214.4) * 0.065 + over(upTo(g, 67_335.84), 61_214.4) * 0.0019 + over(upTo(g, 91_821.6), 67_335.84) * 0.0021 + over(g, 91_821.6) * 0.0024;
  const net = g - social;
  const relief = net <= 14_852 ? 7_302 : net <= 17_673.52 ? 7_302 - 1.75 * (net - 14_852) : net <= 19_747.5 ? 2_364.34 - 1.14 * (net - 17_673.52) : 0;
  const taxable = over(net, 2_000 + relief);
  const state: Band[] = [[12_450, 0.095], [20_200, 0.12], [35_200, 0.15], [60_000, 0.185], [300_000, 0.225], [INF, 0.245]];
  const madrid: Band[] = [[13_362.22, 0.085], [19_004.63, 0.107], [35_425.68, 0.128], [57_320.4, 0.174], [INF, 0.205]];
  return {
    tax: over(bands(taxable, state), bands(5_550, state)) + over(bands(taxable, madrid), bands(5_956.65, madrid)),
    social,
  };
};

const it = (g: number): Cut => {
  const social = upTo(g, 122_295) * 0.0919 + over(upTo(g, 122_295), 56_224) * 0.01;
  const r = g - social;
  const work =
    (r <= 15_000 ? 1_955 : r <= 28_000 ? 1_910 + (1_190 * (28_000 - r)) / 13_000 : r <= 50_000 ? (1_910 * (50_000 - r)) / 22_000 : 0) +
    (r > 25_000 && r <= 35_000 ? 65 : 0);
  const wedge = r > 20_000 && r <= 32_000 ? 1_000 : r > 32_000 && r <= 40_000 ? (1_000 * (40_000 - r)) / 8_000 : 0;
  const bonus = r <= 8_500 ? r * 0.071 : r <= 15_000 ? r * 0.053 : r <= 20_000 ? r * 0.048 : 0;
  const first = bands(r, [[28_000, 0.23], [50_000, 0.33], [INF, 0.43]]);
  // Low pay gets 1,200 a year back once the tax is more than the work credit less 75
  const low = r <= 15_000 && first > work - 75 ? 1_200 : 0;
  const national = over(first, work + wedge);
  const local = national <= 0 ? 0 : bands(r, [[15_000, 0.0123], [28_000, 0.0158], [50_000, 0.0172], [INF, 0.0173]]) + (r > 23_000 ? r * 0.008 : 0);
  return { tax: over(national + local, bonus + low), social };
};

const se = (g: number): Cut => {
  const base = 59_200;
  const x = g / base;
  const free = base * (x <= 0.99 ? 0.423 : x <= 2.72 ? 0.423 + 0.2 * (x - 0.99) : x <= 3.11 ? 0.77 : x <= 7.88 ? 0.77 - 0.1 * (x - 3.11) : 0.293);
  const taxable = over(g, free);
  const town = 0.3238;
  const work =
    base * (x <= 0.91 ? x : x <= 3.24 ? 0.91 + 0.3874 * (x - 0.91) : x <= 8.08 ? 1.8126 + 0.251 * (x - 3.24) : 3.027);
  const credit = Math.max(0, work - free) * town + Math.min(1_500, over(taxable, 40_000) * 0.0075);
  // The 7% pension fee is given back in full as a tax credit, so it does not change take-home
  return { tax: over(taxable * town + over(taxable, 643_000) * 0.2, credit) + Math.min(1_184, taxable * 0.01), social: 0 };
};

const dk = (g: number): Cut => {
  const labour = g * 0.08;
  const after = g - labour;
  const free = 54_100;
  const work = Math.min(63_300, g * 0.1275) + Math.min(3_100, over(g, 235_200) * 0.045);
  return {
    tax:
      labour + over(after, free) * 0.1201 + over(after, free + work) * 0.2505 +
      over(after, 641_200) * 0.075 + over(after, 777_900) * 0.075 + over(after, 2_592_700) * 0.05,
    social: Math.min(g, 1_188),
  };
};

const no = (g: number): Cut => ({
  tax:
    over(g, Math.min(95_700, g * 0.46) + 114_540) * 0.22 +
    bands(g, [[226_100, 0], [318_300, 0.017], [725_050, 0.04], [980_100, 0.137], [1_467_200, 0.168], [INF, 0.178]]),
  social: Math.min(g * 0.076, over(g, 99_650) * 0.25),
});

const fi = (g: number): Cut => {
  const social = g * (0.073 + 0.0089 + 0.0088);
  const net = over(g, 750);
  const taxable = over(net, social);
  const basic = Math.max(0, Math.min(taxable, 4_270) - over(taxable, 4_270) * 0.18);
  const base = taxable - basic;
  const credit = Math.max(0, Math.min(3_430, over(net, 2_500) * 0.18) - over(net, 35_000) * 0.02);
  const state = bands(base, [[22_000, 0.1264], [32_600, 0.19], [40_100, 0.3025], [52_100, 0.3325], [INF, 0.375]]);
  return { tax: over(state + base * (0.0757 + 0.011), credit) + Math.min(160, over(net, 15_000) * 0.025), social };
};

const at = (g: number): Cut => {
  // Fourteen pay cheques: the last two, holiday and Christmas pay, are taxed at a flat 6%
  const usual = (g * 12) / 14;
  const extra = g - usual;
  const s1 = upTo(usual, 6_930 * 12) * 0.1807;
  const s2 = upTo(extra, 13_860) * 0.1707;
  const taxable = over(usual - s1, 132);
  const tax = bands(taxable, [[13_539, 0], [21_992, 0.2], [36_458, 0.3], [70_365, 0.4], [104_859, 0.48], [1_000_000, 0.5], [INF, 0.55]]);
  const flat = bands(over(extra - s2, 620), [[24_380, 0.06], [49_380, 0.27], [82_713, 0.3575], [INF, 0.5]]);
  return { tax: over(tax, 496) + (extra > 2_600 ? flat : 0), social: s1 + s2 };
};

const be = (g: number): Cut => {
  const own = g * 0.1307;
  const month = g / 12;
  const special = month <= 1_945 ? 0 : month <= 2_190 ? (month - 1_945) * 0.0422 : Math.min(60.94, 10.33 + (month - 2_190) * 0.011);
  const net = g - own;
  const taxable = net - Math.min(6_070, net * 0.3);
  const list: Band[] = [[16_720, 0.25], [29_510, 0.4], [51_070, 0.45], [INF, 0.5]];
  return { tax: over(bands(taxable, list), 11_180 * 0.25) * 1.07, social: own + special * 12 };
};

const pt = (g: number): Cut => {
  const social = g * 0.11;
  const taxable = over(g, Math.max(4_587.09, social));
  // Decree-Law 212/2026 cut the first six rates in November, back to January
  const tax = bands(taxable, [
    [8_342, 0.122], [12_587, 0.152], [17_838, 0.207], [23_089, 0.236], [29_397, 0.306], [43_090, 0.346], [46_566, 0.431], [86_634, 0.446], [INF, 0.48],
  ]);
  return {
    // No one is taxed below the minimum income, and tax climbs back gently above it
    tax: Math.min(over(g, 12_880) * 0.7, tax) + over(upTo(taxable, 250_000), 80_000) * 0.025 + over(taxable, 250_000) * 0.05,
    social,
  };
};

const ch = (g: number): Cut => {
  const social = g * 0.053 + upTo(g, 148_200) * 0.011 + (g > 22_680 ? Math.max(3_780, over(upTo(g, 90_720), 26_460)) * 0.05 : 0);
  const net = g - social;
  const work = Math.min(4_000, Math.max(2_000, net * 0.03));
  const f = over(net, work + 1_800);
  const federal =
    f > 793_900 ? f * 0.115
    : bands(f, [[15_200, 0], [33_200, 0.0077], [43_500, 0.0088], [58_000, 0.0264], [76_200, 0.0297], [82_100, 0.0594], [108_900, 0.066], [141_500, 0.088], [185_100, 0.11], [INF, 0.132]]);
  const simple = bands(over(net, work + 2_900), [
    [7_000, 0], [12_000, 0.02], [16_800, 0.03], [24_800, 0.04], [34_500, 0.05], [45_700, 0.06], [58_800, 0.07], [76_400, 0.08], [110_400, 0.09], [144_100, 0.1], [197_400, 0.11], [266_700, 0.12], [INF, 0.13],
  ]);
  return { tax: federal + simple * 2.14 + Math.min(24, net), social };
};

const jp = (g: number): Cut => {
  const social = upTo(g, 1_390_000 * 12) * (0.04925 + 0.00115) + upTo(g, 650_000 * 12) * 0.0915 + g * 0.005;
  const deduct =
    g <= 2_200_000 ? 740_000 : g <= 3_600_000 ? g * 0.3 + 80_000 : g <= 6_600_000 ? g * 0.2 + 440_000 : g <= 8_500_000 ? g * 0.1 + 1_100_000 : 1_950_000;
  const income = over(g, deduct);
  const basic = income <= 4_890_000 ? 1_040_000 : income <= 6_550_000 ? 670_000 : income <= 23_500_000 ? 620_000 : 0;
  const national =
    bands(over(income, basic + social), [[1_950_000, 0.05], [3_300_000, 0.1], [6_950_000, 0.2], [9_000_000, 0.23], [18_000_000, 0.33], [40_000_000, 0.4], [INF, 0.45]]) * 1.021;
  const local = over(income, 430_000 + social);
  return { tax: national + (local > 0 ? over(local * 0.1, 2_500) + 5_000 : 0), social };
};

const kr = (g: number): Cut => {
  const health = g * 0.03595;
  const pension = upTo(g, 6_480_000 * 12) * 0.0475;
  const social = pension + health * 1.1314 + g * 0.009;
  const deduct = Math.min(20_000_000, bands(g, [[5_000_000, 0.7], [15_000_000, 0.4], [45_000_000, 0.15], [100_000_000, 0.05], [INF, 0.02]]));
  const tax = bands(over(g, deduct + 1_500_000 + social), [
    [14_000_000, 0.06], [50_000_000, 0.15], [88_000_000, 0.24], [150_000_000, 0.35], [300_000_000, 0.38], [500_000_000, 0.4], [1_000_000_000, 0.42], [INF, 0.45],
  ]);
  const cap =
    g <= 33_000_000 ? 740_000
    : g <= 70_000_000 ? Math.max(660_000, 740_000 - (g - 33_000_000) * 0.008)
    : g <= 120_000_000 ? Math.max(500_000, 660_000 - (g - 70_000_000) * 0.5)
    : Math.max(200_000, 500_000 - (g - 120_000_000) * 0.5);
  const credit = Math.min(cap, bands(tax, [[1_300_000, 0.55], [INF, 0.3]]));
  return { tax: over(tax, credit + 130_000) * 1.1, social };
};

const sg = (g: number): Cut => ({
  tax: bands(over(g, 1_000), [
    [20_000, 0], [30_000, 0.02], [40_000, 0.035], [80_000, 0.07], [120_000, 0.115], [160_000, 0.15], [200_000, 0.18], [240_000, 0.19], [280_000, 0.195], [320_000, 0.2], [500_000, 0.22], [1_000_000, 0.23], [INF, 0.24],
  ]),
  social: 0,
});

const hk = (g: number): Cut => {
  const social = g < 7_100 * 12 ? 0 : Math.min(18_000, g * 0.05);
  const net = g - social;
  const steps = bands(over(net, 145_000), [[50_000, 0.02], [100_000, 0.06], [150_000, 0.1], [200_000, 0.14], [INF, 0.17]]);
  return { tax: Math.min(steps, bands(net, [[5_000_000, 0.15], [INF, 0.16]])), social };
};

const vn = (g: number): Cut => {
  // The cap is 20 times the reference wage, which rose on 1 July 2026. Newcomers pay no unemployment insurance
  const social = upTo(g, 584_400_000) * 0.095;
  return { tax: bands(over(g, 186_000_000 + social), [[120e6, 0.05], [360e6, 0.1], [720e6, 0.2], [1_200e6, 0.3], [INF, 0.35]]), social };
};

const ind = (g: number): Cut => {
  const income = over(g, 75_000);
  const full = bands(income, [[400_000, 0], [800_000, 0.05], [1_200_000, 0.1], [1_600_000, 0.15], [2_000_000, 0.2], [2_400_000, 0.25], [INF, 0.3]]);
  const social = g * 0.12;
  // Nothing up to 1,200,000, and never more than what is earned above it
  const tax = Math.min(full, over(income, 1_200_000));
  const extra = income > 20_000_000 ? 0.25 : income > 10_000_000 ? 0.15 : income > 5_000_000 ? 0.1 : 0;
  return { tax: tax * (1 + extra) * 1.04, social };
};

const pk = (g: number): Cut => ({
  tax: bands(g, [[600_000, 0], [1_200_000, 0.01], [2_200_000, 0.11], [3_200_000, 0.2], [4_100_000, 0.25], [5_600_000, 0.29], [7_000_000, 0.32], [INF, 0.35]]),
  social: 0,
});

const bd = (g: number): Cut => ({
  tax: bands(g - Math.min(g / 3, 500_000), [[400_000, 0], [700_000, 0.1], [1_100_000, 0.15], [1_600_000, 0.2], [3_600_000, 0.25], [INF, 0.3]]),
  social: 0,
});

const mv = (g: number): Cut => ({ tax: bands(g, [[720_000, 0], [1_200_000, 0.055], [1_800_000, 0.08], [2_400_000, 0.12], [INF, 0.15]]), social: 0 });

const my = (g: number): Cut => {
  // Newcomers put 2% into the provident fund. Cover for injuries off work, 0.75% paid by the worker, began in June 2026 and stays compulsory for foreign workers
  const social = g * 0.02 + upTo(g, 72_000) * (0.005 + (0.0075 * 7) / 12);
  return {
    tax: bands(over(g, 9_000 + Math.min(g * 0.02, 4_000)), [
      [5_000, 0], [20_000, 0.01], [35_000, 0.03], [50_000, 0.06], [70_000, 0.11], [100_000, 0.19], [400_000, 0.25], [600_000, 0.26], [2_000_000, 0.28], [INF, 0.3],
    ]),
    social,
  };
};

const th = (g: number): Cut => {
  const social = Math.min(g * 0.05, 10_500);
  return {
    tax: bands(over(g, Math.min(g / 2, 100_000) + 60_000 + social), [[150_000, 0], [300_000, 0.05], [500_000, 0.1], [750_000, 0.15], [1_000_000, 0.2], [2_000_000, 0.25], [5_000_000, 0.3], [INF, 0.35]]),
    social,
  };
};

const id = (g: number): Cut => {
  const saving = g * 0.02;
  return {
    tax: bands(over(g, Math.min(g * 0.05, 6e6) + saving + 54e6), [[60e6, 0.05], [250e6, 0.15], [500e6, 0.25], [5_000e6, 0.3], [INF, 0.35]]),
    social: saving + upTo(g, 144e6) * 0.01,
  };
};

const ph = (g: number): Cut => {
  const social = upTo(g, 35_000 * 12) * 0.05 + upTo(g, 100_000 * 12) * 0.025;
  return { tax: bands(over(g, social), [[250_000, 0], [400_000, 0.15], [800_000, 0.2], [2_000_000, 0.25], [8_000_000, 0.3], [INF, 0.35]]), social };
};

const cn = (g: number): Cut => {
  const social = upTo(g, 37_731 * 12) * 0.105;
  return { tax: bands(over(g, 60_000 + social), [[36_000, 0.03], [144_000, 0.1], [300_000, 0.2], [420_000, 0.25], [660_000, 0.3], [960_000, 0.35], [INF, 0.45]]), social };
};

const kh = (g: number): Cut => ({
  tax: bands(g, [[18e6, 0], [24e6, 0.05], [102e6, 0.1], [150e6, 0.15], [INF, 0.2]]),
  social: upTo(g, 1_200_000 * 12) * 0.02,
});

const za = (g: number): Cut => ({
  tax: over(bands(g, [[245_100, 0.18], [383_100, 0.26], [530_200, 0.31], [695_800, 0.36], [887_000, 0.39], [1_878_600, 0.41], [INF, 0.45]]), 17_820),
  social: upTo(g, 17_712 * 12) * 0.01,
});

const ke = (g: number): Cut => {
  const social = upTo(g, 108_000 * 12) * 0.06 + g * 0.0275;
  const housing = g * 0.015;
  const tax = over(bands(over(g, social + housing), [[288_000, 0.1], [388_000, 0.25], [6_000_000, 0.3], [9_600_000, 0.325], [INF, 0.35]]), 28_800);
  return { tax: tax + housing, social };
};

const ng = (g: number): Cut => {
  const social = g * 0.08;
  return { tax: bands(over(g, social), [[800_000, 0], [3e6, 0.15], [12e6, 0.18], [25e6, 0.21], [50e6, 0.23], [INF, 0.25]]), social };
};

const eg = (g: number): Cut => {
  const social = upTo(g, 16_700 * 12) * 0.11;
  return { tax: bands(over(g, 20_000 + social), [[40_000, 0], [55_000, 0.1], [70_000, 0.15], [200_000, 0.2], [400_000, 0.225], [1_200_000, 0.25], [INF, 0.275]]), social };
};

const br = (g: number): Cut => {
  const social = bands(upTo(g / 12, 8_475.55), [[1_621, 0.075], [2_902.84, 0.09], [4_354.27, 0.12], [INF, 0.14]]) * 12;
  // The yearly return allows a fifth of pay, up to 17,640, in place of what was really spent
  const taxable = over(g, Math.max(social, Math.min(17_640, g * 0.2)));
  const tax = bands(taxable, [[29_145.6, 0], [33_919.8, 0.075], [45_012.6, 0.15], [55_976.16, 0.225], [INF, 0.275]]);
  // Since 2026 nothing is due up to 60,000 a year, and less than before up to 88,200
  const cut = g <= 60_000 ? tax : g <= 88_200 ? over(8_429.73, g * 0.095575) : 0;
  return { tax: over(tax, cut), social };
};

const pl = (g: number): Cut => {
  const social = upTo(g, 282_600) * 0.1126 + g * 0.0245;
  return { tax: over(bands(over(g, social + 3_000), [[120_000, 0.12], [INF, 0.32]]), 3_600), social: social + (g - social) * 0.09 };
};

const cz = (g: number): Cut => ({
  tax: over(bands(g, [[1_762_812, 0.15], [INF, 0.23]]), 30_840),
  social: upTo(g, 2_350_416) * 0.071 + g * 0.045,
});

const hu = (g: number): Cut => ({ tax: g * 0.15, social: g * 0.185 });

const gr = (g: number): Cut => {
  // The cap counts fourteen pay cheques
  const social = upTo(g, 7_761.94 * 14) * 0.1337;
  const income = over(g, social);
  const credit = Math.max(0, 777 - over(income, 12_000) * 0.02);
  return { tax: over(bands(income, [[10_000, 0.09], [20_000, 0.2], [30_000, 0.26], [40_000, 0.34], [60_000, 0.39], [INF, 0.44]]), credit), social };
};

const ro = (g: number): Cut => {
  // The minimum wage went from 4,050 to 4,325 a month in July. Pay up to 2,000 above it gets part of it free of tax
  const least = 4_187.5;
  const free = least * 0.2 * Math.min(1, over(1, over(g / 12, least) / 2_000)) * 12;
  return { tax: over(g * 0.65, free) * 0.1, social: g * 0.35 };
};

const cy = (g: number): Cut => {
  const social = upTo(g, 68_904) * 0.088 + upTo(g, 180_000) * 0.0265;
  return { tax: bands(over(g, social), [[22_000, 0], [32_000, 0.2], [42_000, 0.25], [72_000, 0.3], [INF, 0.35]]), social };
};

const none = (): Cut => ({ tax: 0, social: 0 });

/**
 * Money put into the worker's own retirement account in a year, by law, from both the worker and the employer.
 * The worker's part is already within `social`. Only what a newcomer gets is here: state pensions, voluntary
 * plans and the Gulf's leaving pay are not. From PwC's Worldwide Tax Summaries.
 */
const FUNDS: Record<string, (g: number) => number> = {
  // 12% from the employer, less the 15% tax on what goes in
  AU: (g) => upTo(g, 32_500 / 0.12) * 0.12 * 0.85,
  HK: (g) => (g < 7_100 * 12 ? 0 : 2 * Math.min(18_000, g * 0.05)),
  MY: (g) => g * 0.04,
  ID: (g) => g * 0.057,
  // 8.33 of the employer's 12% goes to a state pension instead
  IN: (g) => g * (0.24 - 0.0833),
  NG: (g) => g * 0.18,
  KE: (g) => upTo(g, 108_000 * 12) * 0.12,
  CN: (g) => upTo(g, 37_731 * 12) * 0.08,
  CH: (g) => (g > 22_680 ? Math.max(3_780, over(upTo(g, 90_720), 26_460)) * 0.1 : 0),
};
export const ownFund = (id: string, gross: number) => FUNDS[id]?.(gross) ?? 0;

/** Tax on bank interest where it has a rate of its own. Elsewhere it is taxed on top of pay. */
const BANK_TAX: Record<string, number> = {
  SG: 0, HK: 0, MY: 0, VN: 0, EG: 0, AE: 0, QA: 0, SA: 0, CY: 0,
  ID: 0.2, PH: 0.2, PK: 0.2, CN: 0.2, TH: 0.15, KE: 0.15, BR: 0.15, KR: 0.154, JP: 0.20315,
  DE: 0.26375, FR: 0.314, ES: 0.19, IT: 0.26, AT: 0.25, BE: 0.15, IE: 0.33, NL: 0.36, PT: 0.28, FI: 0.3,
  SE: 0.3, NO: 0.22, PL: 0.19, CZ: 0.15, HU: 0.28, GR: 0.15, RO: 0.1,
};
/** Tax on a year's bank interest, for someone also earning `gross`. Australia's Medicare levy counts interest too */
export const interestTax = (c: Country, gross: number, interest: number) =>
  interest <= 0 ? 0 : c.id in BANK_TAX ? interest * BANK_TAX[c.id] : c.cut(gross + interest).tax - c.cut(gross).tax + (c.id === "AU" ? c.cut(gross + interest).social - c.cut(gross).social : 0);

export interface Country {
  id: string;
  currency: string;
  /** The place whose local taxes are used, when they vary */
  where?: string;
  cut: (gross: number) => Cut;
}

/** Every country except Sri Lanka, whose own engine handles it. */
export const COUNTRIES = [
  { id: "US", currency: "USD", where: "the chosen state", cut: us },
  { id: "GB", currency: "GBP", where: "England", cut: gb },
  { id: "AU", currency: "AUD", cut: au },
  { id: "NZ", currency: "NZD", cut: nz },
  { id: "CA", currency: "CAD", where: "Ontario", cut: ca },
  { id: "SG", currency: "SGD", cut: sg },
  { id: "AE", currency: "AED", where: "Dubai", cut: none },
  { id: "QA", currency: "QAR", cut: none },
  { id: "JP", currency: "JPY", where: "Tokyo", cut: jp },
  { id: "KR", currency: "KRW", cut: kr },
  { id: "HK", currency: "HKD", cut: hk },
  { id: "DE", currency: "EUR", cut: de },
  { id: "CH", currency: "CHF", where: "Zurich", cut: ch },
  { id: "IE", currency: "EUR", cut: ie },
  { id: "NL", currency: "EUR", cut: nl },
  { id: "FR", currency: "EUR", cut: fr },
  { id: "ES", currency: "EUR", where: "Madrid", cut: es },
  { id: "IT", currency: "EUR", where: "Milan", cut: it },
  { id: "PT", currency: "EUR", cut: pt },
  { id: "AT", currency: "EUR", cut: at },
  { id: "BE", currency: "EUR", cut: be },
  { id: "SE", currency: "SEK", cut: se },
  { id: "DK", currency: "DKK", cut: dk },
  { id: "NO", currency: "NOK", cut: no },
  { id: "FI", currency: "EUR", cut: fi },
  { id: "VN", currency: "VND", cut: vn },
  { id: "IN", currency: "INR", cut: ind },
  { id: "PK", currency: "PKR", cut: pk },
  { id: "BD", currency: "BDT", cut: bd },
  { id: "MV", currency: "MVR", cut: mv },
  { id: "MY", currency: "MYR", cut: my },
  { id: "TH", currency: "THB", cut: th },
  { id: "ID", currency: "IDR", cut: id },
  { id: "PH", currency: "PHP", cut: ph },
  { id: "KH", currency: "KHR", cut: kh },
  { id: "CN", currency: "CNY", where: "Shanghai", cut: cn },
  { id: "SA", currency: "SAR", cut: none },
  { id: "ZA", currency: "ZAR", cut: za },
  { id: "KE", currency: "KES", cut: ke },
  { id: "NG", currency: "NGN", cut: ng },
  { id: "EG", currency: "EGP", cut: eg },
  { id: "BR", currency: "BRL", cut: br },
  { id: "PL", currency: "PLN", cut: pl },
  { id: "CZ", currency: "CZK", cut: cz },
  { id: "HU", currency: "HUF", cut: hu },
  { id: "GR", currency: "EUR", cut: gr },
  { id: "RO", currency: "RON", cut: ro },
  { id: "CY", currency: "EUR", cut: cy },
] as const satisfies readonly Country[];

export type CountryId = (typeof COUNTRIES)[number]["id"];
