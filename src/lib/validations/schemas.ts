import { z } from "zod";

export const employeeSchema = z.object({
  employee_code: z.string().trim().min(1, "Employee code is required").max(40),
  first_name: z.string().trim().min(1, "First name is required").max(80),
  last_name: z.string().trim().min(1, "Last name is required").max(80),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  job_position: z.string().trim().max(100).optional().or(z.literal("")),
  employment_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  employment_status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED", "TERMINATED"]).default("ACTIVE"),
  project_id: z.string().uuid().optional().or(z.literal("")),
  daily_rate: z.coerce.number().min(0, "Daily rate must be >= 0").optional(),
  overtime_multiplier: z.coerce.number().min(1).max(5).default(1),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
});

export const invitationSchema = z.object({
  employee_id: z.string().uuid(),
  email: z.string().trim().email("Valid email is required"),
  role: z.enum(["ADMIN", "WORKER"]).default("WORKER"),
});

export const employeeLoginSchema = z.object({
  employee_id: z.string().uuid(),
  email: z.string().trim().email("Valid email is required"),
  role: z.enum(["ADMIN", "WORKER"]).default("WORKER"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const projectSchema = z.object({
  name: z.string().trim().min(2, "Project name is required").max(160),
  code: z.string().trim().min(1, "Project code is required").max(40),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  client: z.string().trim().max(160).optional().or(z.literal("")),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  status: z.enum(["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"]).default("PLANNED"),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  expected_end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  budget: z.coerce.number().min(0).optional(),
  progress: z.coerce.number().int().min(0).max(100).default(0),
});

export const siteSchema = z.object({
  project_id: z.string().uuid(),
  name: z.string().trim().min(2, "Site name is required").max(160),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  instructions: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const manualAttendanceSchema = z
  .object({
    attendance_id: z.string().uuid().optional().or(z.literal("")),
    employee_id: z.string().uuid("Employee is required"),
    project_id: z.string().uuid().optional().or(z.literal("")),
    site_id: z.string().uuid().optional().or(z.literal("")),
    clock_in_at: z.string().min(1, "Clock-in time is required"),
    clock_out_at: z.string().optional().or(z.literal("")),
    break_minutes: z.coerce.number().int().min(0).max(720).default(0),
    approved: z.boolean().default(true),
    reason: z.string().trim().max(500).optional().or(z.literal("")),
    notes: z.string().trim().max(1000).optional().or(z.literal("")),
  })
  .refine(
    (data) => !data.attendance_id || (data.reason && data.reason.trim().length >= 3),
    {
      message: "Correction reason (min 3 characters) is required when editing attendance",
      path: ["reason"],
    },
  );

export const taskSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(200),
  description: z.string().trim().max(4000).optional().or(z.literal("")),
  project_id: z.string().uuid("Project is required"),
  site_id: z.string().uuid().optional().or(z.literal("")),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  status: z.enum(["NEW", "IN_PROGRESS", "COMPLETED", "APPROVED", "REJECTED"]).default("NEW"),
  deadline: z.string().optional().or(z.literal("")),
  supervisor_name: z.string().trim().max(120).optional().or(z.literal("")),
  supervisor_phone: z.string().trim().max(40).optional().or(z.literal("")),
  employee_ids: z.array(z.string().uuid()).min(1, "Assign at least one worker"),
});

export const dailyReportSchema = z.object({
  report_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  project_id: z.string().uuid("Project is required"),
  site_id: z.string().uuid().optional().or(z.literal("")),
  work_description: z.string().trim().min(3, "Work performed description is required").max(4000),
  completed_tasks: z.array(z.string()).default([]),
  problems: z.string().trim().max(2000).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  hours_worked: z.coerce.number().min(0).max(24),
});

export const payrollItemSchema = z.object({
  payroll_record_id: z.string().uuid(),
  item_type: z.enum(["BONUS", "DEDUCTION"]),
  description: z.string().trim().min(2).max(200),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
});

export const payrollAdjustmentSchema = z.object({
  payroll_record_id: z.string().uuid(),
  amount: z.coerce.number().refine((v) => v !== 0, "Adjustment cannot be zero"),
  reason: z.string().trim().min(3, "Reason is required").max(500),
});

export const advanceRequestSchema = z.object({
  employee_id: z.string().uuid().optional(),
  amount: z.coerce.number().positive("Advance amount must be greater than 0"),
  reason: z.string().trim().min(2, "Reason is required").max(500),
});

export const salaryPaymentSchema = z.object({
  payroll_record_id: z.string().uuid(),
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  payment_method: z.enum(["BANK_TRANSFER", "CASH", "OTHER"]),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reference: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const companySettingsSchema = z.object({
  name: z.string().trim().min(2, "Company name is required").max(160),
  currency: z.string().trim().min(3).max(6).default("MKD"),
  timezone: z.string().trim().min(2).max(60).default("Europe/Skopje"),
  default_language: z.enum(["mk", "en"]).default("mk"),
  standard_hours_per_day: z.coerce.number().min(1).max(24).default(8),
  overtime_threshold_hours: z.coerce.number().min(1).max(24).default(8),
  overtime_multiplier: z.coerce.number().min(1).max(5).default(1),
  overtime_requires_approval: z.boolean().default(true),
  daily_report_required: z.boolean().default(true),
  daily_report_photos_required: z.coerce.number().int().min(0).max(20).default(0),
  allow_gps_tracking: z.boolean().default(true),
  auto_flag_missing_clockout_hours: z.coerce.number().int().min(4).max(48).default(14),
});

export const registerBusinessSchema = z.object({
  business_name: z.string().trim().min(2, "Business name is required").max(160),
  owner_name: z.string().trim().min(2, "Owner name is required").max(120),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
});

export const companyProfileSchema = z.object({
  name: z.string().trim().min(2, "Company name is required").max(160),
  legal_name: z.string().trim().max(200).optional().or(z.literal("")),
  tax_id: z.string().trim().max(60).optional().or(z.literal("")),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  website: z.string().trim().max(200).optional().or(z.literal("")),
});

export const geofenceSchema = z.object({
  geofence_enabled: z.boolean().default(false),
  geofence_latitude: z.coerce.number().min(-90).max(90).optional(),
  geofence_longitude: z.coerce.number().min(-180).max(180).optional(),
  geofence_radius_m: z.coerce.number().int().min(10).max(5000).default(200),
});

export const expenseSchema = z.object({
  project_id: z.string().uuid().optional().or(z.literal("")),
  site_id: z.string().uuid().optional().or(z.literal("")),
  supplier_id: z.string().uuid().optional().or(z.literal("")),
  category: z.enum(["MATERIALS", "FUEL", "MACHINE_SERVICE", "OTHER"]).default("OTHER"),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date is required"),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  receipt_path: z.string().trim().max(500).optional().or(z.literal("")),
});
