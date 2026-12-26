export function formatLKR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.round(showDecimals ? safe * 100 : safe) / (showDecimals ? 100 : 1));
  return `LKR ${formatted}`;
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-LK", {
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export function formatCompactLKR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    return `${sign}${val % 1 === 0 ? val.toFixed(0) : val.toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    const val = abs / 1_000;
    return `${sign}${val >= 100 ? val.toFixed(0) : val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function formatPercent(decimal: number, decimals = 1): string {
  const safe = Number.isFinite(decimal) ? decimal : 0;
  return `${(safe * 100).toFixed(decimals)}%`;
}

/** 12.5% stays 12.5%, but 36.0% becomes 36% */
export function formatShortPercent(decimal: number, decimals = 1): string {
  const safe = Number.isFinite(decimal) ? decimal : 0;
  return `${Number((safe * 100).toFixed(decimals))}%`;
}
