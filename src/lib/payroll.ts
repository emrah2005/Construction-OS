export type SalaryMethod = "DAILY" | "HOURLY" | "MONTHLY";

export interface PayrollConfig {
  method: SalaryMethod;
  standardHoursPerDay: number;
  dailyRate?: number;
  hourlyRate?: number;
  monthlyRate?: number;
  overtimeMultiplier?: number;
}

export function roundMkd(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateEligiblePay(
  eligibleHours: number,
  overtimeHours: number,
  config: PayrollConfig,
) {
  const standardHours = config.standardHoursPerDay || 8;
  let base = 0;

  if (config.method === "DAILY") {
    base = ((config.dailyRate || 0) / standardHours) * eligibleHours;
  } else if (config.method === "HOURLY") {
    base = (config.hourlyRate || 0) * eligibleHours;
  } else {
    base = config.monthlyRate || 0;
  }

  const overtimeRate =
    config.method === "HOURLY"
      ? (config.hourlyRate || 0) * (config.overtimeMultiplier || 1.5)
      : config.method === "DAILY"
        ? ((config.dailyRate || 0) / standardHours) *
          (config.overtimeMultiplier || 1.5)
        : (config.monthlyRate || 0) / (standardHours * 22) *
          (config.overtimeMultiplier || 1.5);

  return {
    basePay: roundMkd(base),
    overtimePay: roundMkd(overtimeRate * overtimeHours),
  };
}

export function formatMkd(value: number) {
  return new Intl.NumberFormat("mk-MK", {
    style: "currency",
    currency: "MKD",
    maximumFractionDigits: 0,
  }).format(value);
}
