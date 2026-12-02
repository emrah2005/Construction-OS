import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";

async function findCompanyIdByCustomer(
  admin: ReturnType<typeof createAdminClient>,
  customerId: string,
): Promise<string | null> {
  const { data } = await admin
    .from("companies")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  return data?.id ?? null;
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const admin = createAdminClient();
  const customerId =
    typeof session.customer === "string" ? session.customer : session.customer?.id;
  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;
  if (!customerId || !subscriptionId) return;

  let companyId =
    (session.metadata?.company_id as string | undefined) ?? null;

  if (!companyId) {
    companyId = await findCompanyIdByCustomer(admin, customerId);
  }
  if (!companyId) return;

  const stripe = getStripe();
  if (!stripe) return;
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const item = subscription.items.data[0];
  const interval = item?.price?.recurring?.interval;
  const plan = interval === "year" ? "yearly" : "monthly";

  await admin
    .from("companies")
    .update({
      stripe_customer_id: customerId,
      stripe_subscription_id: subscriptionId,
      subscription_plan: plan,
      subscription_status:
        subscription.status === "trialing" ? "trialing" : subscription.status === "active" ? "active" : "past_due",
      current_period_end: item?.current_period_end
        ? new Date(item.current_period_end * 1000).toISOString()
        : null,
    })
    .eq("id", companyId);
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const admin = createAdminClient();
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;
  const companyId = await findCompanyIdByCustomer(admin, customerId);
  if (!companyId) return;

  const item = subscription.items.data[0];
  const interval = item?.price?.recurring?.interval;
  const plan = interval === "year" ? "yearly" : "monthly";
  const status =
    subscription.status === "active"
      ? "active"
      : subscription.status === "trialing"
        ? "trialing"
        : subscription.status === "past_due"
          ? "past_due"
          : "canceled";

  await admin
    .from("companies")
    .update({
      stripe_subscription_id: subscription.id,
      subscription_plan: plan,
      subscription_status: status,
      current_period_end: item?.current_period_end
        ? new Date(item.current_period_end * 1000).toISOString()
        : null,
    })
    .eq("id", companyId);
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const admin = createAdminClient();
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;
  const companyId = await findCompanyIdByCustomer(admin, customerId);
  if (!companyId) return;

  await admin
    .from("companies")
    .update({
      stripe_subscription_id: null,
      subscription_status: "canceled",
      current_period_end: null,
    })
    .eq("id", companyId);
}

export async function POST(request: Request) {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !webhookSecret) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case "customer.subscription.updated":
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      default:
        break;
    }
  } catch (err) {
    console.error("stripe webhook error", err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
