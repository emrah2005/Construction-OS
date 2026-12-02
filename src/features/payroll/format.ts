export function formatMoney(value: number, locale: "mk" | "en" = "mk"): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
  return locale === "mk" ? `${formatted} МКД` : `${formatted} MKD`;
}

export function payrollMonthLabel(periodMonth: string): string {
  return `${periodMonth.slice(5, 7)}/${periodMonth.slice(0, 4)}`;
}
