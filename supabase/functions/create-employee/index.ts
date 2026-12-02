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
    if (request.method !== "POST") throw new Error("Method not allowed");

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
    if (!["OWNER", "ADMIN"].includes(callerProfile.role)) throw new Error("Forbidden");

    const body = await request.json();
    const employeeCode = String(body.employee_code || "").trim();
    const firstName = String(body.first_name || "").trim();
    const lastName = String(body.last_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const dailyRate = body.daily_rate === "" || body.daily_rate == null
      ? null
      : Number(body.daily_rate);
    const effectiveFrom = String(body.effective_from || new Date().toISOString().slice(0, 10));
    const phone = String(body.phone || "").trim() || null;
    const jobPosition = String(body.job_position || "").trim() || null;

    if (!employeeCode || !firstName || !lastName || !email || !password) {
      throw new Error("Шифра, име, презиме, е-пошта и лозинка се задолжителни.");
    }
    if (password.length < 8) throw new Error("Лозинката мора да содржи најмалку 8 знаци.");
    if (dailyRate !== null && (!Number.isFinite(dailyRate) || dailyRate < 0)) {
      throw new Error("Дневницата мора да биде валиден позитивен износ.");
    }
    if (dailyRate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) {
      throw new Error("Датумот на примена на дневницата е невалиден.");
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: createdUser, error: createUserError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { first_name: firstName, last_name: lastName },
    });
    if (createUserError || !createdUser.user) {
      throw createUserError || new Error("Не може да се креира корисничка сметка.");
    }

    const userId = createdUser.user.id;
    const { error: profileCreateError } = await admin.from("profiles").insert({
      id: userId,
      company_id: callerProfile.company_id,
      role: "WORKER",
      first_name: firstName,
      last_name: lastName,
      phone,
      active: true,
    });

    if (profileCreateError) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(userId);
      if (cleanupError) {
        throw new Error(`${profileCreateError.message}; auth-user cleanup failed: ${cleanupError.message}`);
      }
      throw profileCreateError;
    }

    const { data: employee, error: employeeCreateError } = await admin
      .from("employees")
      .insert({
        company_id: callerProfile.company_id,
        profile_id: userId,
        employee_code: employeeCode,
        first_name: firstName,
        last_name: lastName,
        email,
        phone,
        job_position: jobPosition,
        employment_type: "FULL_TIME",
        employment_status: "ACTIVE",
      })
      .select("id")
      .single();

    if (employeeCreateError || !employee) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(userId);
      if (cleanupError) {
        throw new Error(`${employeeCreateError?.message || "Не може да се креира вработениот."}; auth-user cleanup failed: ${cleanupError.message}`);
      }
      throw employeeCreateError || new Error("Не може да се креира вработениот.");
    }

    if (dailyRate !== null) {
      const { error: rateError } = await admin.from("employee_salary_rates").insert({
        company_id: callerProfile.company_id,
        employee_id: employee.id,
        method: "DAILY",
        daily_rate: dailyRate,
        effective_from: effectiveFrom,
      });

      if (rateError) {
        const { error: employeeCleanupError } = await admin
          .from("employees")
          .delete()
          .eq("id", employee.id);
        const { error: authCleanupError } = await admin.auth.admin.deleteUser(userId);
        if (employeeCleanupError || authCleanupError) {
          throw new Error(
            `${rateError.message}; cleanup failed: ${employeeCleanupError?.message || authCleanupError?.message}`,
          );
        }
        throw rateError;
      }
    }

    return new Response(JSON.stringify({ success: true, employeeId: employee.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status =
      message === "Unauthorized" ? 401 :
      message === "Forbidden" ? 403 :
      message === "Method not allowed" ? 405 : 400;
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
