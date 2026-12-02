/**
 * Secure Owner Bootstrap Script (server-only CLI utility).
 *
 * Usage:
 *   node --env-file=.env.local scripts/create-owner.ts \
 *     --company "Моја Градба ДООЕЛ" \
 *     --email "owner@company.mk" \
 *     --password "StrongPassword123!" \
 *     --firstName "Александар" \
 *     --lastName "Петровски"
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL in env.
 * Refuses to run if an OWNER profile already exists.
 */

import { createClient } from "@supabase/supabase-js";

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith("--") && i + 1 < argv.length) {
      args[token.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }

  const args = parseArgs(process.argv.slice(2));
  const companyName = args.company?.trim();
  const email = args.email?.trim().toLowerCase();
  const password = args.password;
  const firstName = args.firstName?.trim() || "Owner";
  const lastName = args.lastName?.trim() || "";

  if (!companyName || !email || !password || password.length < 8) {
    console.error(
      'Required flags: --company "<name>" --email "<email>" --password "<min 8 chars>" [--firstName "<name>"] [--lastName "<name>"]',
    );
    process.exit(1);
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { count, error: countError } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "OWNER");

  if (countError) {
    console.error("Failed to check existing owners:", countError.message);
    process.exit(1);
  }

  if ((count ?? 0) > 0) {
    console.error("Refusing to bootstrap: an OWNER account already exists.");
    process.exit(1);
  }

  const slug =
    companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `company-${Date.now()}`;

  const { data: company, error: companyError } = await admin
    .from("companies")
    .insert({ name: companyName, slug, currency: "MKD", timezone: "Europe/Skopje" })
    .select("id")
    .single();

  if (companyError || !company) {
    console.error("Failed to create company:", companyError?.message);
    process.exit(1);
  }

  await admin.from("company_settings").insert({ company_id: company.id });

  const { data: userData, error: userError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: firstName, last_name: lastName },
  });

  if (userError || !userData.user) {
    await admin.from("companies").delete().eq("id", company.id);
    console.error("Failed to create auth user:", userError?.message);
    process.exit(1);
  }

  const userId = userData.user.id;

  const { error: profileError } = await admin.from("profiles").insert({
    id: userId,
    company_id: company.id,
    role: "OWNER",
    first_name: firstName,
    last_name: lastName,
    active: true,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    await admin.from("companies").delete().eq("id", company.id);
    console.error("Failed to create owner profile:", profileError.message);
    process.exit(1);
  }

  await admin.from("employees").insert({
    company_id: company.id,
    profile_id: userId,
    employee_code: "OWN-001",
    first_name: firstName,
    last_name: lastName || "Owner",
    email,
    job_position: "Owner",
    employment_type: "FULL_TIME",
    employment_status: "ACTIVE",
  });

  console.log(`Owner created successfully: ${email} (company_id=${company.id})`);
}

void main();
