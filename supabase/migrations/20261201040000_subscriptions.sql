-- SaaS subscription billing: trial + Stripe-managed plans.

alter table public.companies
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text,
  add column if not exists subscription_plan text check (subscription_plan in ('monthly', 'yearly')),
  add column if not exists subscription_status text not null default 'trialing'
    check (subscription_status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete')),
  add column if not exists trial_ends_at timestamptz,
  add column if not exists current_period_end timestamptz;

create index if not exists idx_companies_stripe_customer on public.companies(stripe_customer_id);
create index if not exists idx_companies_subscription_status on public.companies(subscription_status);

-- Existing companies keep full access (grandfathered).
update public.companies
set subscription_status = 'active',
    trial_ends_at = null
where subscription_status = 'trialing';
