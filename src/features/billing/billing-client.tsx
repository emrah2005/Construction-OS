"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Badge } from "@/components/ui/primitives";
import { createCheckoutSessionAction, createPortalSessionAction } from "./actions";

interface BillingCompany {
  id: string;
  name: string;
  subscription_plan?: string | null;
  subscription_status?: string | null;
  trial_ends_at?: string | null;
  current_period_end?: string | null;
  stripe_customer_id?: string | null;
}

const STATUS_LABELS: Record<string, { label: string; tone: "success" | "warning" | "neutral" | "danger" }> = {
  trialing: { label: "Пробен период", tone: "warning" },
  active: { label: "Активна", tone: "success" },
  past_due: { label: "Надлежна уплата", tone: "danger" },
  canceled: { label: "Откажана", tone: "neutral" },
  incomplete: { label: "Неполна", tone: "neutral" },
};

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("mk-MK", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function trialDaysLeft(trialEndsAt?: string | null): number | null {
  if (!trialEndsAt) return null;
  const diff = new Date(trialEndsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 86_400_000));
}

export function BillingClient({ company }: { company: BillingCompany }) {
  const searchParams = useSearchParams();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState("");

  const status = company.subscription_status ?? "trialing";
  const statusInfo = STATUS_LABELS[status] ?? STATUS_LABELS.trialing;
  const daysLeft = trialDaysLeft(company.trial_ends_at);
  const hasSubscription = Boolean(company.stripe_customer_id && status !== "canceled");
  const checkoutStatus = searchParams.get("checkout");

  async function handleCheckout(plan: "monthly" | "yearly") {
    setLoadingPlan(plan);
    setError("");
    const res = await createCheckoutSessionAction(plan);
    if (res?.error) {
      setError(res.error);
      setLoadingPlan(null);
    }
  }

  async function handlePortal() {
    setLoadingPlan("portal");
    setError("");
    const res = await createPortalSessionAction();
    if (res?.error) {
      setError(res.error);
      setLoadingPlan(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {checkoutStatus === "success" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          Плаќањето е успешно. Претплатата ќе се активира за неколку секунди.
        </div>
      )}
      {checkoutStatus === "cancel" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Плаќањето е откажано.
        </div>
      )}

      <Card className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#07172B] dark:text-white">Статус на претплата</h2>
            <p className="mt-1 text-sm text-slate-500">{company.name}</p>
          </div>
          <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
        </div>

        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          {status === "trialing" && daysLeft !== null && (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <dt className="text-xs font-semibold uppercase text-slate-400">Пробен период</dt>
              <dd className="mt-1 text-2xl font-bold text-[#07172B] dark:text-white">
                {daysLeft} {daysLeft === 1 ? "ден" : "дена"}
              </dd>
              <p className="mt-1 text-xs text-slate-500">до {formatDate(company.trial_ends_at)}</p>
            </div>
          )}
          {company.subscription_plan && (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <dt className="text-xs font-semibold uppercase text-slate-400">План</dt>
              <dd className="mt-1 text-2xl font-bold text-[#07172B] dark:text-white">
                {company.subscription_plan === "yearly" ? "Годишен — €150" : "Месечен — €15"}
              </dd>
              <p className="mt-1 text-xs text-slate-500">
                {company.current_period_end
                  ? `обновување ${formatDate(company.current_period_end)}`
                  : ""}
              </p>
            </div>
          )}
        </dl>
      </Card>

      <Card className="p-6">
        <h3 className="text-lg font-bold text-[#07172B] dark:text-white">
          {hasSubscription ? "Управувајте со претплатата" : "Изберете план"}
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          {hasSubscription
            ? "Променете го планот, ажурирајте го начинот на плаќање или откажете ја претплатата."
            : "1 месец бесплатно. Потоа €15 месечно или €150 годишно (2 месеци бесплатно)."}
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </div>
        )}

        {!hasSubscription ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border-2 border-[#28C5F5] bg-[#F0FAFF] p-5 dark:bg-slate-900">
              <p className="text-sm font-semibold text-slate-500">Месечно</p>
              <p className="mt-2 text-3xl font-bold text-[#07172B] dark:text-white">€15</p>
              <p className="text-sm text-slate-500">/ месец</p>
              <button
                type="button"
                onClick={() => handleCheckout("monthly")}
                disabled={loadingPlan !== null}
                className="mt-4 w-full rounded-xl bg-[#07172B] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#102A46] disabled:opacity-60"
              >
                {loadingPlan === "monthly" ? "Се пренасочувате…" : "Избери месечен"}
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-700">
              <p className="text-sm font-semibold text-slate-500">Годишно</p>
              <p className="mt-2 text-3xl font-bold text-[#07172B] dark:text-white">€150</p>
              <p className="text-sm text-slate-500">/ година · заштедувате €30</p>
              <button
                type="button"
                onClick={() => handleCheckout("yearly")}
                disabled={loadingPlan !== null}
                className="mt-4 w-full rounded-xl border border-[#07172B] px-4 py-3 text-sm font-semibold text-[#07172B] transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:text-white dark:hover:bg-slate-800"
              >
                {loadingPlan === "yearly" ? "Се пренасочувате…" : "Избери годишен"}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handlePortal}
            disabled={loadingPlan !== null}
            className="mt-6 rounded-xl bg-[#07172B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#102A46] disabled:opacity-60"
          >
            {loadingPlan === "portal" ? "Се вчитува…" : "Управувај со наплатата"}
          </button>
        )}
      </Card>
    </div>
  );
}
