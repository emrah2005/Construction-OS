"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Image from "next/image";
import { Eye, EyeOff } from "lucide-react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: String(form.get("email")).trim().toLowerCase(),
      password: String(form.get("password")),
    });

    if (signInError || !data.user) {
      setLoading(false);
      setError(signInError?.message || "Невалидна е-пошта или лозинка.");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, active")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profile && !profile.active) {
      await supabase.auth.signOut();
      setLoading(false);
      setError("Вашата сметка е деактивирана. Контактирајте го администраторот.");
      return;
    }

    const nextParam = searchParams.get("next");
    const safeNext =
      nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
        ? nextParam
        : null;

    const isWorker = profile?.role === "WORKER";
    const destination = profileError || !profile
      ? safeNext || "/"
      : isWorker
        ? safeNext && safeNext.startsWith("/worker")
          ? safeNext
          : "/worker/attendance"
        : safeNext || "/dashboard";

    setLoading(false);
    router.push(destination);
    router.refresh();
  }

  return (
    <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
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
        Лозинка
        <span className="relative mt-2 block">
          <input
            name="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 pr-12 text-base outline-none transition focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            placeholder="••••••••"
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
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-semibold text-[#0B91B6] hover:underline">
          Заборавена лозинка?
        </Link>
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-[#07172B] px-4 py-3.5 font-semibold text-white transition hover:bg-[#102A46] disabled:opacity-60"
      >
        {loading ? "Се најавува…" : "Најава"}
      </button>
      <p className="text-center text-sm text-slate-500">
        Нова компанија?{" "}
        <Link href="/register" className="font-semibold text-[#0B91B6] hover:underline">
          Регистрирајте бизнис
        </Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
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
            Управување со градби
          </p>
          <h1 className="text-5xl font-semibold leading-[1.05]">
            Секој проект.
            <br />
            Секој тим.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-slate-300">
            Единствена платформа за присутност, задачи, дневни извештаи, платен список и плаќања.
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
          <h2 className="text-3xl font-bold text-[#07172B] dark:text-white">Најавете се</h2>
          <p className="mt-2 text-sm text-slate-500">Пристапете до вашата работна компанија.</p>
          <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-xl bg-slate-100" />}>
            <LoginForm />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
