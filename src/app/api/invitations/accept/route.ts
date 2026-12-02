import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashInviteToken, isInvitationValid } from "@/lib/permissions/invitations";
import { acceptInvitationSchema } from "@/lib/validations/schemas";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing invitation token" }, { status: 400 });
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Server invitation service is not configured (missing SUPABASE_SERVICE_ROLE_KEY)." },
      { status: 503 },
    );
  }

  try {
    const admin = createAdminClient();
    const tokenHash = hashInviteToken(token);

    const { data: invitation } = await admin
      .from("employee_invitations")
      .select("id, email, role, expires_at, used_at, revoked_at, company_id, employee_id")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!invitation) {
      return NextResponse.json({ error: "Invalid invitation link." }, { status: 404 });
    }

    const check = isInvitationValid(invitation);
    if (!check.valid) {
      return NextResponse.json({ error: check.reason }, { status: 410 });
    }

    const [{ data: company }, { data: employee }] = await Promise.all([
      admin.from("companies").select("name").eq("id", invitation.company_id).maybeSingle(),
      admin
        .from("employees")
        .select("first_name, last_name")
        .eq("id", invitation.employee_id)
        .maybeSingle(),
    ]);

    return NextResponse.json({
      email: invitation.email,
      role: invitation.role,
      companyName: company?.name ?? "Construction OS",
      employeeName: employee ? `${employee.first_name} ${employee.last_name}`.trim() : "",
      expiresAt: invitation.expires_at,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to verify invitation";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Server invitation service is not configured (missing SUPABASE_SERVICE_ROLE_KEY)." },
      { status: 503 },
    );
  }

  try {
    const body = await request.json();
    const parsed = acceptInvitationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const tokenHash = hashInviteToken(parsed.data.token);

    const { data: invitation } = await admin
      .from("employee_invitations")
      .select("id, company_id, employee_id, email, role, expires_at, used_at, revoked_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!invitation) {
      return NextResponse.json({ error: "Invalid invitation token." }, { status: 404 });
    }

    const check = isInvitationValid(invitation);
    if (!check.valid) {
      return NextResponse.json({ error: check.reason }, { status: 410 });
    }

    const { data: employee, error: empError } = await admin
      .from("employees")
      .select("id, first_name, last_name, phone, profile_id")
      .eq("id", invitation.employee_id)
      .eq("company_id", invitation.company_id)
      .single();

    if (empError || !employee) {
      return NextResponse.json({ error: "Employee record not found." }, { status: 404 });
    }

    if (employee.profile_id) {
      return NextResponse.json(
        { error: "This employee already has an active login account." },
        { status: 409 },
      );
    }

    const { data: created, error: createUserError } = await admin.auth.admin.createUser({
      email: invitation.email.toLowerCase(),
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        first_name: employee.first_name,
        last_name: employee.last_name,
      },
    });

    if (createUserError || !created.user) {
      return NextResponse.json(
        { error: createUserError?.message ?? "Failed to create account." },
        { status: 400 },
      );
    }

    const userId = created.user.id;
    const assignedRole = invitation.role === "ADMIN" ? "ADMIN" : "WORKER";

    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      company_id: invitation.company_id,
      role: assignedRole,
      first_name: employee.first_name,
      last_name: employee.last_name,
      phone: employee.phone,
      active: true,
    });

    if (profileError) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: profileError.message }, { status: 500 });
    }

    const { error: linkError } = await admin
      .from("employees")
      .update({ profile_id: userId, email: invitation.email.toLowerCase() })
      .eq("id", employee.id)
      .eq("company_id", invitation.company_id);

    if (linkError) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: linkError.message }, { status: 500 });
    }

    await admin
      .from("employee_invitations")
      .update({ used_at: new Date().toISOString() })
      .eq("id", invitation.id);

    await admin.from("audit_logs").insert({
      company_id: invitation.company_id,
      actor_id: userId,
      action: "INVITATION_ACCEPTED",
      entity_type: "employee_invitations",
      entity_id: invitation.id,
      after_values: {
        employee_id: employee.id,
        email: invitation.email.toLowerCase(),
        role: assignedRole,
      },
    });

    return NextResponse.json({
      success: true,
      email: invitation.email.toLowerCase(),
      role: assignedRole,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to activate account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
