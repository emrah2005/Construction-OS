"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertManagerContext, isOwnerRole } from "@/lib/permissions/auth";
import { employeeLoginSchema, employeeSchema, invitationSchema } from "@/lib/validations/schemas";
import { generateInviteToken } from "@/lib/permissions/invitations";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSkopjeDateString } from "@/lib/calculations/attendance";

export async function createEmployeeAction(formData: Record<string, unknown>) {
  try {
    const ctx = await assertManagerContext();
    const parsed = employeeSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
    }

    const v = parsed.data;
    const supabase = await createClient();

    const { data: employee, error: insertError } = await supabase
      .from("employees")
      .insert({
        company_id: ctx.companyId,
        employee_code: v.employee_code,
        first_name: v.first_name,
        last_name: v.last_name,
        phone: v.phone || null,
        email: v.email ? v.email.toLowerCase() : null,
        address: v.address || null,
        job_position: v.job_position || null,
        employment_start_date: v.employment_start_date || getSkopjeDateString(),
        employment_status: v.employment_status,
        employment_type: "FULL_TIME",
      })
      .select("id")
      .single();

    if (insertError || !employee) {
      return { error: insertError?.message ?? "Failed to create employee" };
    }

    if (v.daily_rate !== undefined && Number.isFinite(v.daily_rate)) {
      const effectiveFrom = v.effective_from || v.employment_start_date || getSkopjeDateString();
      const { error: rateError } = await supabase.from("employee_salary_rates").insert({
        company_id: ctx.companyId,
        employee_id: employee.id,
        method: "DAILY",
        daily_rate: v.daily_rate,
        overtime_multiplier: v.overtime_multiplier ?? 1,
        effective_from: effectiveFrom,
      });
      if (rateError) {
        return { error: `Employee created, but salary rate failed: ${rateError.message}` };
      }
    }

    if (v.project_id) {
      await supabase.from("project_members").upsert(
        {
          company_id: ctx.companyId,
          project_id: v.project_id,
          employee_id: employee.id,
          role: "MEMBER",
        },
        { onConflict: "project_id,employee_id" },
      );
    }

    revalidatePath("/employees");
    revalidatePath("/dashboard");
    return { success: true, id: employee.id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create employee" };
  }
}

export async function updateEmployeeAction(
  employeeId: string,
  formData: Record<string, unknown>,
) {
  try {
    const ctx = await assertManagerContext();
    const parsed = employeeSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
    }

    const v = parsed.data;
    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("employees")
      .select("id, profile_id")
      .eq("id", employeeId)
      .eq("company_id", ctx.companyId)
      .single();

    if (fetchError || !existing) {
      return { error: "Employee not found" };
    }

    const { error: updateError } = await supabase
      .from("employees")
      .update({
        employee_code: v.employee_code,
        first_name: v.first_name,
        last_name: v.last_name,
        phone: v.phone || null,
        email: v.email ? v.email.toLowerCase() : null,
        address: v.address || null,
        job_position: v.job_position || null,
        employment_start_date: v.employment_start_date || null,
        employment_status: v.employment_status,
      })
      .eq("id", employeeId)
      .eq("company_id", ctx.companyId);

    if (updateError) {
      return { error: updateError.message };
    }

    // Never overwrite historical salary rate rows: close previous active rate and insert new row
    if (v.daily_rate !== undefined && Number.isFinite(v.daily_rate)) {
      const effectiveFrom = v.effective_from || getSkopjeDateString();
      const { data: currentRate } = await supabase
        .from("employee_salary_rates")
        .select("id, daily_rate, overtime_multiplier, effective_from")
        .eq("company_id", ctx.companyId)
        .eq("employee_id", employeeId)
        .is("effective_to", null)
        .order("effective_from", { ascending: false })
        .limit(1)
        .maybeSingle();

      const rateChanged =
        !currentRate ||
        Number(currentRate.daily_rate) !== v.daily_rate ||
        Number(currentRate.overtime_multiplier) !== (v.overtime_multiplier ?? 1);

      if (rateChanged) {
        if (currentRate) {
          if (effectiveFrom <= currentRate.effective_from) {
            return {
              error: `New rate effective date must be after current rate date (${currentRate.effective_from}) to preserve salary history.`,
            };
          }
          const prevDate = new Date(`${effectiveFrom}T00:00:00Z`);
          prevDate.setUTCDate(prevDate.getUTCDate() - 1);
          const effectiveTo = prevDate.toISOString().slice(0, 10);

          const { error: closeError } = await supabase
            .from("employee_salary_rates")
            .update({ effective_to: effectiveTo })
            .eq("id", currentRate.id)
            .eq("company_id", ctx.companyId);

          if (closeError) return { error: closeError.message };
        }

        const { error: insertRateError } = await supabase
          .from("employee_salary_rates")
          .insert({
            company_id: ctx.companyId,
            employee_id: employeeId,
            method: "DAILY",
            daily_rate: v.daily_rate,
            overtime_multiplier: v.overtime_multiplier ?? 1,
            effective_from: effectiveFrom,
          });

        if (insertRateError) return { error: insertRateError.message };
      }
    }

    if (v.project_id) {
      await supabase.from("project_members").upsert(
        {
          company_id: ctx.companyId,
          project_id: v.project_id,
          employee_id: employeeId,
          role: "MEMBER",
        },
        { onConflict: "project_id,employee_id" },
      );
    }

    revalidatePath("/employees");
    revalidatePath(`/employees/${employeeId}`);
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to update employee" };
  }
}

export async function toggleEmployeeStatusAction(
  employeeId: string,
  nextStatus: "ACTIVE" | "INACTIVE",
) {
  try {
    const ctx = await assertManagerContext();
    const supabase = await createClient();

    const { data: employee, error: fetchError } = await supabase
      .from("employees")
      .select("id, profile_id")
      .eq("id", employeeId)
      .eq("company_id", ctx.companyId)
      .single();

    if (fetchError || !employee) {
      return { error: "Employee not found" };
    }

    const { error } = await supabase
      .from("employees")
      .update({
        employment_status: nextStatus,
        archived_at: nextStatus === "INACTIVE" ? new Date().toISOString() : null,
      })
      .eq("id", employeeId)
      .eq("company_id", ctx.companyId);

    if (error) return { error: error.message };

    if (employee.profile_id) {
      await supabase
        .from("profiles")
        .update({ active: nextStatus === "ACTIVE" })
        .eq("id", employee.profile_id)
        .eq("company_id", ctx.companyId);
    }

    revalidatePath("/employees");
    revalidatePath(`/employees/${employeeId}`);
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to change employee status" };
  }
}

export async function createEmployeeInvitationAction(formData: {
  employee_id: string;
  email: string;
  role: "ADMIN" | "WORKER";
}) {
  try {
    const ctx = await assertManagerContext();
    const parsed = invitationSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid invitation data" };
    }

    if (parsed.data.role === "ADMIN" && !isOwnerRole(ctx.role)) {
      return { error: "Only the company Owner can invite Admin accounts." };
    }

    const supabase = await createClient();
    const { data: employee } = await supabase
      .from("employees")
      .select("id, profile_id")
      .eq("id", parsed.data.employee_id)
      .eq("company_id", ctx.companyId)
      .single();

    if (!employee) {
      return { error: "Employee not found" };
    }
    if (employee.profile_id) {
      return { error: "This employee already has an active login account." };
    }

    // Revoke any previous pending invitations for this employee
    await supabase
      .from("employee_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("company_id", ctx.companyId)
      .eq("employee_id", employee.id)
      .is("used_at", null)
      .is("revoked_at", null);

    const { rawToken, tokenHash } = generateInviteToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    const { error: insertError } = await supabase.from("employee_invitations").insert({
      company_id: ctx.companyId,
      employee_id: employee.id,
      email: parsed.data.email.toLowerCase(),
      role: parsed.data.role,
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_by: ctx.userId,
    });

    if (insertError) return { error: insertError.message };

    // Save email on employee record if missing
    await supabase
      .from("employees")
      .update({ email: parsed.data.email.toLowerCase() })
      .eq("id", employee.id)
      .eq("company_id", ctx.companyId);

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const activationUrl = `${baseUrl.replace(/\/$/, "")}/invite/${rawToken}`;

    revalidatePath("/employees");
    revalidatePath(`/employees/${employee.id}`);
    return { success: true, activationUrl, expiresAt };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create invitation" };
  }
}

export async function createEmployeeLoginAction(formData: {
  employee_id: string;
  email: string;
  role: "ADMIN" | "WORKER";
  password: string;
}) {
  try {
    const ctx = await assertManagerContext();
    const parsed = employeeLoginSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid login data" };
    }

    if (parsed.data.role === "ADMIN" && !isOwnerRole(ctx.role)) {
      return { error: "Only the company Owner can create Admin accounts." };
    }

    const supabase = await createClient();
    const { data: employee } = await supabase
      .from("employees")
      .select("id, first_name, last_name, phone, profile_id")
      .eq("id", parsed.data.employee_id)
      .eq("company_id", ctx.companyId)
      .single();

    if (!employee) {
      return { error: "Employee not found" };
    }
    if (employee.profile_id) {
      return { error: "This employee already has an active login account." };
    }

    const email = parsed.data.email.toLowerCase();
    const admin = createAdminClient();
    const { data: created, error: createUserError } = await admin.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        first_name: employee.first_name,
        last_name: employee.last_name,
      },
    });

    if (createUserError || !created.user) {
      return { error: createUserError?.message ?? "Failed to create login account" };
    }

    const userId = created.user.id;
    const assignedRole = parsed.data.role;

    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      company_id: ctx.companyId,
      role: assignedRole,
      first_name: employee.first_name,
      last_name: employee.last_name,
      phone: employee.phone,
      active: true,
    });

    if (profileError) {
      await admin.auth.admin.deleteUser(userId);
      return { error: profileError.message };
    }

    const { error: linkError } = await supabase
      .from("employees")
      .update({ profile_id: userId, email })
      .eq("id", employee.id)
      .eq("company_id", ctx.companyId);

    if (linkError) {
      await admin.from("profiles").delete().eq("id", userId);
      await admin.auth.admin.deleteUser(userId);
      return { error: linkError.message };
    }

    await supabase
      .from("employee_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("company_id", ctx.companyId)
      .eq("employee_id", employee.id)
      .is("used_at", null)
      .is("revoked_at", null);

    await admin.from("audit_logs").insert({
      company_id: ctx.companyId,
      actor_id: ctx.userId,
      action: "EMPLOYEE_ACCOUNT_CREATED",
      entity_type: "employees",
      entity_id: employee.id,
      after_values: { email, role: assignedRole },
    });

    revalidatePath("/employees");
    revalidatePath(`/employees/${employee.id}`);
    revalidatePath("/dashboard");
    return { success: true, email };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create login account" };
  }
}

export async function revokeInvitationAction(invitationId: string) {
  try {
    const ctx = await assertManagerContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("employee_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", invitationId)
      .eq("company_id", ctx.companyId);

    if (error) return { error: error.message };

    revalidatePath("/employees");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to revoke invitation" };
  }
}
