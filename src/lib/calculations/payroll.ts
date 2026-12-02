/**
 * Exact monetary calculations for Construction OS Payroll.
 * All money values are processed in integer minor units (1 MKD = 100 deni)
 * to eliminate IEEE-754 floating-point drift.
 */

export interface DailyRateSnapshot {
  dailyRateMkd: number;
  standardHoursPerDay?: number; // default 8
  overtimeThresholdHours?: number; // default 8
  overtimeMultiplier?: number; // default 1.0 (never invent statutory multipliers)
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo?: string | null; // YYYY-MM-DD | null
}

export interface DailyAttendanceInput {
  workDate: string; // YYYY-MM-DD (Europe/Skopje)
  approvedMinutes: number;
}

export interface DailyPayBreakdown {
  workDate: string;
  workedHours: number;
  regularHours: number;
  overtimeHours: number;
  dailyRateMkd: number;
  hourlyEquivalentMkd: number;
  overtimeMultiplier: number;
  basePayMkd: number;
  overtimePayMkd: number;
  totalDayPayMkd: number;
  hasMissingRate: boolean;
}

export interface PayrollTotals {
  workedDays: number;
  workedHours: number;
  regularHours: number;
  overtimeHours: number;
  basePayMkd: number;
  overtimePayMkd: number;
  bonusesMkd: number;
  deductionsMkd: number;
  advancesMkd: number;
  grossMkd: number;
  netMkd: number;
  paidMkd: number;
  adjustmentsMkd: number;
  remainingBalanceMkd: number;
  dailyBreakdown: DailyPayBreakdown[];
}

export function toDeni(mkd: number): number {
  if (!Number.isFinite(mkd)) return 0;
  return Math.round(mkd * 100);
}

export function fromDeni(deni: number): number {
  return Math.round(deni) / 100;
}

export function roundMkd(value: number): number {
  return fromDeni(toDeni(value));
}

/**
 * Find the salary rate effective on a specific YYYY-MM-DD date.
 */
export function resolveRateForDate(
  rates: DailyRateSnapshot[],
  workDate: string,
): DailyRateSnapshot | null {
  const matches = rates
    .filter(
      (rate) =>
        rate.effectiveFrom <= workDate &&
        (!rate.effectiveTo || rate.effectiveTo >= workDate),
    )
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  return matches[0] ?? null;
}

/**
 * Calculate pay for a single day using integer deni math:
 * hourly_equivalent = daily_rate / standard_hours (default 8)
 * regular_pay = hourly_equivalent * min(hours, threshold)
 * overtime_pay = hourly_equivalent * overtime_multiplier * max(0, hours - threshold)
 */
export function calculateDailyRateDay(
  workDate: string,
  approvedMinutes: number,
  rate: DailyRateSnapshot | null,
): DailyPayBreakdown {
  const safeMinutes = Math.max(0, Math.floor(approvedMinutes));
  const workedHours = Math.round((safeMinutes / 60) * 100) / 100;

  if (!rate || safeMinutes === 0) {
    return {
      workDate,
      workedHours,
      regularHours: 0,
      overtimeHours: 0,
      dailyRateMkd: rate?.dailyRateMkd ?? 0,
      hourlyEquivalentMkd: 0,
      overtimeMultiplier: rate?.overtimeMultiplier ?? 1,
      basePayMkd: 0,
      overtimePayMkd: 0,
      totalDayPayMkd: 0,
      hasMissingRate: !rate && safeMinutes > 0,
    };
  }

  const standardHours = rate.standardHoursPerDay && rate.standardHoursPerDay > 0 ? rate.standardHoursPerDay : 8;
  const thresholdHours = rate.overtimeThresholdHours && rate.overtimeThresholdHours > 0 ? rate.overtimeThresholdHours : 8;
  const multiplier = rate.overtimeMultiplier && rate.overtimeMultiplier >= 1 ? rate.overtimeMultiplier : 1;

  const thresholdMinutes = Math.round(thresholdHours * 60);
  const regularMinutes = Math.min(safeMinutes, thresholdMinutes);
  const overtimeMinutes = Math.max(0, safeMinutes - thresholdMinutes);

  const dailyRateDeni = toDeni(rate.dailyRateMkd);
  const standardMinutes = Math.round(standardHours * 60);

  // Use integer numerator / denominator to avoid floating drift
  const basePayDeni = Math.round((dailyRateDeni * regularMinutes) / standardMinutes);
  const multiplierBps = Math.round(multiplier * 10000);
  const overtimePayDeni = Math.round(
    (dailyRateDeni * overtimeMinutes * multiplierBps) / (standardMinutes * 10000),
  );

  const hourlyEquivalentDeni = Math.round(dailyRateDeni / standardHours);

  return {
    workDate,
    workedHours,
    regularHours: Math.round((regularMinutes / 60) * 100) / 100,
    overtimeHours: Math.round((overtimeMinutes / 60) * 100) / 100,
    dailyRateMkd: fromDeni(dailyRateDeni),
    hourlyEquivalentMkd: fromDeni(hourlyEquivalentDeni),
    overtimeMultiplier: multiplier,
    basePayMkd: fromDeni(basePayDeni),
    overtimePayMkd: fromDeni(overtimePayDeni),
    totalDayPayMkd: fromDeni(basePayDeni + overtimePayDeni),
    hasMissingRate: false,
  };
}

/**
 * Aggregate approved attendance days for a period into full payroll totals.
 */
export function calculatePeriodPayroll(params: {
  days: DailyAttendanceInput[];
  rates: DailyRateSnapshot[];
  bonusesMkd?: number;
  deductionsMkd?: number;
  advancesMkd?: number;
  paidMkd?: number;
  adjustmentsMkd?: number;
}): PayrollTotals {
  // Group approved minutes by workDate first
  const minutesByDate = new Map<string, number>();
  for (const entry of params.days) {
    if (entry.approvedMinutes <= 0) continue;
    minutesByDate.set(
      entry.workDate,
      (minutesByDate.get(entry.workDate) ?? 0) + Math.floor(entry.approvedMinutes),
    );
  }

  const sortedDates = Array.from(minutesByDate.keys()).sort();
  const dailyBreakdown: DailyPayBreakdown[] = [];

  let baseDeni = 0;
  let overtimeDeni = 0;
  let totalMinutes = 0;
  let regularMinutes = 0;
  let overtimeMinutes = 0;

  for (const workDate of sortedDates) {
    const mins = minutesByDate.get(workDate) ?? 0;
    const rate = resolveRateForDate(params.rates, workDate);
    const day = calculateDailyRateDay(workDate, mins, rate);
    dailyBreakdown.push(day);

    baseDeni += toDeni(day.basePayMkd);
    overtimeDeni += toDeni(day.overtimePayMkd);
    totalMinutes += mins;
    regularMinutes += Math.round(day.regularHours * 60);
    overtimeMinutes += Math.round(day.overtimeHours * 60);
  }

  const bonusesDeni = toDeni(Math.max(0, params.bonusesMkd ?? 0));
  const deductionsDeni = toDeni(Math.max(0, params.deductionsMkd ?? 0));
  const advancesDeni = toDeni(Math.max(0, params.advancesMkd ?? 0));
  const paidDeni = toDeni(Math.max(0, params.paidMkd ?? 0));
  const adjustmentsDeni = toDeni(params.adjustmentsMkd ?? 0);

  const grossDeni = baseDeni + overtimeDeni + bonusesDeni;
  const netDeni = Math.max(0, grossDeni - deductionsDeni - advancesDeni);
  const payableDeni = Math.max(0, netDeni + adjustmentsDeni);
  const remainingDeni = Math.max(0, payableDeni - paidDeni);

  return {
    workedDays: dailyBreakdown.length,
    workedHours: Math.round((totalMinutes / 60) * 100) / 100,
    regularHours: Math.round((regularMinutes / 60) * 100) / 100,
    overtimeHours: Math.round((overtimeMinutes / 60) * 100) / 100,
    basePayMkd: fromDeni(baseDeni),
    overtimePayMkd: fromDeni(overtimeDeni),
    bonusesMkd: fromDeni(bonusesDeni),
    deductionsMkd: fromDeni(deductionsDeni),
    advancesMkd: fromDeni(advancesDeni),
    grossMkd: fromDeni(grossDeni),
    netMkd: fromDeni(netDeni),
    paidMkd: fromDeni(paidDeni),
    adjustmentsMkd: fromDeni(adjustmentsDeni),
    remainingBalanceMkd: fromDeni(remainingDeni),
    dailyBreakdown,
  };
}

export function formatMkd(value: number, locale: "mk" | "en" = "mk"): string {
  const formatted = new Intl.NumberFormat(locale === "mk" ? "mk-MK" : "en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
  return locale === "mk" ? `${formatted} МКД` : `${formatted} MKD`;
}
