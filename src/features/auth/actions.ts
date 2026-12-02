"use server";

import { registerBusinessSchema } from "@/lib/validations/schemas";
import { createAdminClient } from "@/lib/supabase/admin";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

async function uniqueCompanySlug(admin: ReturnType<typeof createAdminClient>, base: string) {
  const root = slugify(base) || "kompanija";
  for (let i = 0; i < 8; i += 1) {
    const slug = i === 0 ? root : `${root}-${Math.random().toString(36).slice(2, 8)}`;
    const { data } = await admin.from("companies").select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
  }
  return `${root}-${Date.now().toString(36)}`;
}

export async function registerBusinessAction(formData: {
  business_name: string;
  owner_name: string;
  email: string;
  password: string;
  phone?: string;
}) {
  try {
    const parsed = registerBusinessSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid registration data" };
    }

    const email = parsed.data.email.toLowerCase();
    const admin = createAdminClient();
    const { firstName, lastName } = splitName(parsed.data.owner_name);

    const { data: created, error: createUserError } = await admin.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        first_name: firstName,
        last_name: lastName,
      },
    });

    if (createUserError || !created.user) {
      const message = createUserError?.message ?? "Failed to create account";
      return {
        error: /already|registered|exists/i.test(message)
          ? "Е-поштата е веќе регистрирана. Најавете се или користете друга е-пошта."
          : message,
      };
    }

    const userId = created.user.id;
    const slug = await uniqueCompanySlug(admin, parsed.data.business_name);

    const { data: company, error: companyError } = await admin
      .from("companies")
      .insert({
        name: parsed.data.business_name,
        legal_name: parsed.data.business_name,
        slug,
        currency: "MKD",
        timezone: "Europe/Skopje",
        phone: parsed.data.phone || null,
        email,
        subscription_status: "trialing",
        trial_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select("id")
      .single();

    if (companyError || !company) {
      await admin.auth.admin.deleteUser(userId);
      return { error: companyError?.message ?? "Failed to create company" };
    }

    const { error: settingsError } = await admin.from("company_settings").insert({
      company_id: company.id,
    });

    if (settingsError) {
      await admin.from("companies").delete().eq("id", company.id);
      await admin.auth.admin.deleteUser(userId);
      return { error: settingsError.message };
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      company_id: company.id,
      role: "OWNER",
      first_name: firstName || null,
      last_name: lastName || null,
      phone: parsed.data.phone || null,
      active: true,
    });

    if (profileError) {
      await admin.from("companies").delete().eq("id", company.id);
      await admin.auth.admin.deleteUser(userId);
      return { error: profileError.message };
    }

    return { success: true, email };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Registration failed" };
  }
}
