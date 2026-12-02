"use server";

import { redirect } from "next/navigation";
import { getCurrentUserContext, isManagerRole } from "@/lib/permissions/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl, getStripe, isBillingPlan, PLAN_PRICES } from "@/lib/stripe";

// Billing actions must work even when the subscription is inactive, so they
// use getCurrentUserContext + manual role check instead of requireManager
// (which redirects inactive subscriptions to /billing).
async function requireBillingManager() {
  const ctx = await getCurrentUserContext();
  if (!ctx) throw new Error("Unauthorized");
  if (!isManagerRole(ctx.role)) throw new Error("Forbidden");
  return ctx;
}

export async function createCheckoutSessionAction(plan: string) {
  if (!isBillingPlan(plan)) {
    return { error: "Невалиден план." };
  }

  const ctx = await requireBillingManager();
  const stripe = getStripe();
  if (!stripe) {
    return { error: "Плаќањето не е конфигурирано. Контактирајте поддршка." };
  }

  const admin = createAdminClient();
  const { data: company } = await admin
    .from("companies")
    .select("id, name, stripe_customer_id")
    .eq("id", ctx.companyId)
    .maybeSingle();

  if (!company) {
    return { error: "Компанијата не е пронајдена." };
  }

  const price = PLAN_PRICES[plan];
  const appUrl = getAppUrl();

  let customerId = company.stripe_customer_id as string | null;
  if (!customerId) {
    const customer = await stripe.customers.create({
      name: company.name,
      email: ctx.email || undefined,
      metadata: { company_id: company.id },
    });
    customerId = customer.id;
    await admin
      .from("companies")
      .update({ stripe_customer_id: customerId })
      .eq("id", company.id);
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: [
      {
        price_data: {
          currency: "eur",
          unit_amount: price.amountEur * 100,
          recurring: { interval: price.interval },
          product_data: {
            name: `Construction OS — ${price.label}`,
          },
        },
        quantity: 1,
      },
    ],
    metadata: { company_id: company.id, plan },
    subscription_data: {
      metadata: { company_id: company.id, plan },
    },
    success_url: `${appUrl}/billing?checkout=success`,
    cancel_url: `${appUrl}/billing?checkout=cancel`,
  });

  if (!session.url) {
    return { error: "Не успеа создавањето на плаќањето." };
  }

  redirect(session.url);
}

export async function createPortalSessionAction() {
  const ctx = await requireBillingManager();
  const stripe = getStripe();
  if (!stripe) {
    return { error: "Плаќањето не е конфигурирано." };
  }

  const admin = createAdminClient();
  const { data: company } = await admin
    .from("companies")
    .select("stripe_customer_id")
    .eq("id", ctx.companyId)
    .maybeSingle();

  if (!company?.stripe_customer_id) {
    return { error: "Нема активна наплата за управување." };
  }

  const appUrl = getAppUrl();
  const portal = await stripe.billingPortal.sessions.create({
    customer: company.stripe_customer_id,
    return_url: `${appUrl}/billing`,
  });

  redirect(portal.url);
}
