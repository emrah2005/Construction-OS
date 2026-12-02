"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerBusinessAction } from "@/features/auth/actions";

export default function RegisterPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const form = new FormData(event.currentTarget);
    const payload = {
      business_name: String(form.get("business_name") || "").trim(),
      owner_name: String(form.get("owner_name") || "").trim(),
      email: String(form.get("email") || "").trim().toLowerCase(),
      password: String(form.get("password") || ""),
      phone: String(form.get("phone") || "").trim(),
    };

    const res = await registerBusinessAction(payload);
    if (res.error) {
      setLoading(false);
      setError(res.error);
      return;
    }

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: payload.email,
      password: payload.password,
    });

    setLoading(false);
    if (signInError) {
      setError("Сметката е креирана. Најавете се со е-поштата и лозинката.");
      router.push("/login");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_0.9fr] dark:bg-slate-950">
      <section className="hidden flex-col justify-between bg-[#07172B] p-12 text-white lg:flex">
        <div className="flex items-center gap-3 text-lg font-semibold">
          <Image
            src="/logo.png"
            alt="Construction OS"
            width={44}
            height={44}
            className="size-11 rounded-xl"
            priority
          />
          Construction OS
        </div>
        <div className="max-w-xl">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-[#28C5F5]">
            SaaS за градежни компании
          </p>
          <h1 className="text-5xl font-semibold leading-[1.05]">
            Регистрирајте го
            <br />
            вашиот бизнис.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-slate-300">
            Присутност со GPS, задачи, трошоци, материјали и платен список — сè на едно место.
          </p>
        </div>
        <p className="text-sm text-slate-400">Construction OS · MKD · Europe/Skopje</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-10 flex items-center gap-3 font-semibold">
            <Image
              src="/logo.png"
              alt="Construction OS"
              width={40}
              height={40}
              className="size-10 rounded-xl"
            />
            Construction OS
          </div>
          <h2 className="text-3xl font-bold text-[#07172B] dark:text-white">Регистрација на бизнис</h2>
          <p className="mt-2 text-sm text-slate-500">
            Креирајте компанија и станете сопственик. Работниците ги додавате потоа.
          </p>
          <p className="mt-3 rounded-xl border border-[#28C5F5]/40 bg-[#F0FAFF] px-4 py-2.5 text-sm font-semibold text-[#0B91B6] dark:bg-slate-800 dark:text-[#28C5F5]">
            1 месец бесплатно — без картичка. Потоа €15/мес или €150/год.
          </p>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            {error && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Име на бизнис
              <input
                name="business_name"
                required
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-base outline-none transition focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                placeholder="Градба ДОО"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Име и презиме на сопственик
              <input
                name="owner_name"
                required
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-base outline-none transition focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                placeholder="Име Презиме"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Е-пошта
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-base outline-none transition focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                placeholder="ime@kompanija.mk"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Телефон <span className="font-normal text-slate-400">(опционално)</span>
              <input
                name="phone"
                type="tel"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-base outline-none transition focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                placeholder="+389 70 000 000"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Лозинка
              <span className="relative mt-2 block">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 pr-12 text-base outline-none transition focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  placeholder="Најмалку 8 карактери"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Сокриј лозинка" : "Прикажи лозинка"}
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </span>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#07172B] px-4 py-3.5 font-semibold text-white transition hover:bg-[#102A46] disabled:opacity-60"
            >
              {loading ? "Се регистрира…" : "Регистрирај бизнис"}
            </button>
            <p className="text-center text-sm text-slate-500">
              Веќе имате сметка?{" "}
              <Link href="/login" className="font-semibold text-[#0B91B6] hover:underline">
                Најавете се
              </Link>
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
