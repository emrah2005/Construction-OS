import { describe, expect, it } from "vitest";
import { calculateEligiblePay, roundMkd } from "./payroll";

describe("payroll calculations", () => {
  it("calculates daily-rate base pay and overtime", () => {
    const result = calculateEligiblePay(8, 2, {
      method: "DAILY",
      standardHoursPerDay: 8,
      dailyRate: 2000,
      overtimeMultiplier: 1.5,
    });
    expect(result.basePay).toBe(2000);
    expect(result.overtimePay).toBe(750);
  });

  it("calculates hourly-rate pay", () => {
    const result = calculateEligiblePay(40, 4, {
      method: "HOURLY",
      standardHoursPerDay: 8,
      hourlyRate: 250,
      overtimeMultiplier: 1.5,
    });
    expect(result.basePay).toBe(10000);
    expect(result.overtimePay).toBe(1500);
  });

  it("rounds Macedonian denar values safely", () => {
    expect(roundMkd(123.456)).toBe(123.46);
  });
});
