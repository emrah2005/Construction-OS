export interface PayrollPeriod {
  id: string;
  period_month: string;
  status: string;
  approved_at: string | null;
  locked_at: string | null;
  notes: string | null;
}

export interface PayrollDailySnapshot {
  date?: string;
  hours?: number;
  regular_hours?: number;
  overtime_hours?: number;
  daily_rate?: number;
  hourly_equivalent?: number;
  overtime_multiplier?: number;
  base_earned?: number;
  overtime_earned?: number;
  warning?: string;
}

export interface PayrollRecord {
  id: string;
  period_id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  worked_days: number;
  worked_hours: number;
  overtime_hours: number;
  base_amount: number;
  overtime_amount: number;
  bonuses_amount: number;
  deductions_amount: number;
  advances_amount: number;
  gross_amount: number;
  net_amount: number;
  paid_amount: number;
  daily_rate_snapshot: number | null;
  status: string;
  calculation_snapshot: {
    standard_hours_per_day?: number;
    overtime_threshold_hours?: number;
    default_overtime_multiplier?: number;
    days?: PayrollDailySnapshot[];
  } | null;
}

export interface PayrollRecordRow {
  id: string;
  period_id: string;
  employee_id: string;
  worked_days: number;
  worked_hours: number;
  overtime_hours: number;
  base_amount: number;
  overtime_amount: number;
  bonuses_amount: number;
  deductions_amount: number;
  advances_amount: number;
  gross_amount: number;
  net_amount: number;
  paid_amount: number;
  daily_rate_snapshot: number | null;
  status: string;
  calculation_snapshot: PayrollRecord["calculation_snapshot"];
  employees?:
    | { first_name: string; last_name: string; employee_code: string }
    | Array<{ first_name: string; last_name: string; employee_code: string }>
    | null;
}

export function normalizePayrollRecord(row: PayrollRecordRow): PayrollRecord {
  const employee = Array.isArray(row.employees) ? row.employees[0] : row.employees;
  return {
    id: row.id,
    period_id: row.period_id,
    employee_id: row.employee_id,
    employee_name: employee ? `${employee.first_name} ${employee.last_name}` : "—",
    employee_code: employee?.employee_code ?? "—",
    worked_days: Number(row.worked_days || 0),
    worked_hours: Number(row.worked_hours || 0),
    overtime_hours: Number(row.overtime_hours || 0),
    base_amount: Number(row.base_amount || 0),
    overtime_amount: Number(row.overtime_amount || 0),
    bonuses_amount: Number(row.bonuses_amount || 0),
    deductions_amount: Number(row.deductions_amount || 0),
    advances_amount: Number(row.advances_amount || 0),
    gross_amount: Number(row.gross_amount || 0),
    net_amount: Number(row.net_amount || 0),
    paid_amount: Number(row.paid_amount || 0),
    daily_rate_snapshot: row.daily_rate_snapshot == null ? null : Number(row.daily_rate_snapshot),
    status: row.status,
    calculation_snapshot: row.calculation_snapshot ?? null,
  };
}

export function payrollMonthLabel(periodMonth: string): string {
  return periodMonth.slice(0, 7);
}
