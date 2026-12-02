import "server-only";
import Stripe from "stripe";

export type BillingPlan = "monthly" | "yearly";

export const PLAN_PRICES: Record<
  BillingPlan,
  { amountEur: number; interval: "month" | "year"; label: string }
> = {
  monthly: { amountEur: 15, interval: "month", label: "Месечно — €15" },
  yearly: { amountEur: 150, interval: "year", label: "Годишно — €150" },
};

export function isBillingPlan(value: unknown): value is BillingPlan {
  return value === "monthly" || value === "yearly";
}

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export function getAppUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    "http://localhost:3000";
  const withProtocol = raw.startsWith("http") ? raw : `https://${raw}`;
  return withProtocol.replace(/\/$/, "");
}
