"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface InviteInfo {
  email: string;
  role: string;
  companyName: string;
  employeeName: string;
  expiresAt: string;
}

export default function InviteActivationPage() {
  const router = useRouter();

  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  useEffect(() => {
    async function verify() {
      const token = window.location.pathname.split("/").filter(Boolean).pop() ?? "";
      if (!token) {
        setError("Невалиден линк за покана.");
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/invitations/accept?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Поканата е невалидна или истечена.");
        } else {
          setInfo(data);
        }
      } catch {
        setError("Грешка при проверка на поканата.");
      } finally {
        setLoading(false);
      }
    }
    void verify();
  }, []);

  async function handleActivate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Лозинката мора да содржи најмалку 8 знаци.");
      return;
    }
    if (password !== confirm) {
      setError("Лозинките не се совпаѓаат.");
      return;
    }

    setSubmitting(true);
    try {
      const token = window.location.pathname.split("/").filter(Boolean).pop() ?? "";
      const res = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Активацијата не успеа.");
        setSubmitting(false);
        return;
      }

      // Sign in automatically with the newly activated credentials
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: data.email,
        password,
      });

      setDone(true);
      if (!signInError) {
        const destination = data.role === "WORKER" ? "/worker/attendance" : "/dashboard";
        router.push(destination);
      }
    } catch {
      setError("Мрежна грешка при активација.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#F5F7FA] px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex items-center gap-3 font-semibold text-[#07172B] dark:text-white">
          <Image
            src="/logo.png"
            alt="Construction OS"
            width={40}
            height={40}
            className="size-10 rounded-xl"
          />
          Construction OS
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Се проверува поканата…</p>
        ) : done ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
            <h1 className="text-xl font-bold text-[#07172B] dark:text-white">Сметката е активирана</h1>
            <p className="text-sm text-slate-500">Се пренасочувате кон апликацијата…</p>
            <Link
              href="/login"
              className="inline-block rounded-lg bg-[#07172B] px-4 py-2.5 text-sm font-semibold text-white"
            >
              Најава
            </Link>
          </div>
        ) : !info ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <ShieldAlert className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="font-semibold">Поканата не е валидна</p>
                <p className="mt-1">{error}</p>
              </div>
            </div>
            <Link
              href="/login"
              className="block text-center text-sm font-semibold text-[#0B91B6]"
            >
              Назад кон најава
            </Link>
          </div>
        ) : (
          <form onSubmit={handleActivate} className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-[#07172B] dark:text-white">Активирајте ја сметката</h1>
              <p className="mt-1 text-sm text-slate-500">
                {info.companyName} · {info.employeeName} ({info.email})
              </p>
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Нова лозинка (мин. 8 знаци)
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Потврди лозинка
              <input
                type="password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#07172B] py-3 text-sm font-semibold text-white transition hover:bg-[#102A46] disabled:opacity-60"
            >
              {submitting ? "Се активира…" : "Активирај сметка"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
