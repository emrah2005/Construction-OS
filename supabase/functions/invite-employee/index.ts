import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = request.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await caller.auth.getUser();
    if (userError || !userData.user) throw new Error("Unauthorized");

    const { data: callerProfile, error: profileError } = await caller
      .from("profiles")
      .select("company_id, role")
      .eq("id", userData.user.id)
      .single();
    if (profileError || !callerProfile) throw new Error("Profile not found");
    if (!["OWNER", "ADMIN"].includes(callerProfile.role)) {
      throw new Error("Forbidden");
    }

    const body = await request.json();
    const employeeId = body.employeeId as string;
    const email = String(body.email || "").trim().toLowerCase();
    if (!employeeId || !email) throw new Error("employeeId and email are required");

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: employee, error: employeeError } = await admin
      .from("employees")
      .select("id, company_id")
      .eq("id", employeeId)
      .eq("company_id", callerProfile.company_id)
      .single();
    if (employeeError || !employee) throw new Error("Employee not found");

    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email);
    if (inviteError) throw inviteError;

    await admin.from("profiles").upsert({
      id: invited.user!.id,
      company_id: employee.company_id,
      role: "WORKER",
      active: true,
    });
    await admin.from("employees").update({ profile_id: invited.user!.id, email }).eq("id", employee.id);

    await admin.from("audit_logs").insert({
      company_id: employee.company_id,
      actor_id: userData.user.id,
      action: "EMPLOYEE_INVITED",
      entity_type: "employees",
      entity_id: employee.id,
      after_values: { email, invitedUserId: invited.user!.id },
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message === "Unauthorized" || message === "Forbidden" ? 403 : 400;
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
