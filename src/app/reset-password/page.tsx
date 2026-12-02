"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    const confirm = String(form.get("confirm"));
    if (password !== confirm) {
      setError("Лозинките не се совпаѓаат.");
      return;
    }
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) setError(updateError.message);
    else router.push("/");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#F5F7FA] px-6">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-[#07172B]">Нова лозинка</h1>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <label className="mt-6 block text-sm font-semibold text-slate-700">
          Лозинка
          <input name="password" type="password" required minLength={8} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3.5" />
        </label>
        <label className="mt-4 block text-sm font-semibold text-slate-700">
          Потврди лозинка
          <input name="confirm" type="password" required minLength={8} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3.5" />
        </label>
        <button className="mt-5 w-full rounded-xl bg-[#07172B] py-3.5 font-semibold text-white">Зачувај лозинка</button>
      </form>
    </main>
  );
}
