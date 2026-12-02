"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft } from "lucide-react";

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      String(form.get("email")),
      { redirectTo: `${window.location.origin}/reset-password` },
    );
    if (resetError) setError(resetError.message);
    else setSent(true);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#F5F7FA] px-6">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-8 flex items-center gap-3 font-semibold text-[#07172B]">
          <Image
            src="/logo.png"
            alt="Construction OS"
            width={40}
            height={40}
            className="size-10 rounded-xl"
          />
          Construction OS
        </div>
        {sent ? (
          <div>
            <h1 className="text-2xl font-bold text-[#07172B]">Пратено е барање</h1>
            <p className="mt-2 text-sm text-slate-500">Ако сметката постои, ќе добиете линк за ресетирање на лозинка.</p>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-[#07172B]">Заборавена лозинка</h1>
            <p className="mt-2 text-sm text-slate-500">Внесете ја вашата е-пошта за безбедно ресетирање.</p>
            {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <label className="mt-6 block text-sm font-semibold text-slate-700">
              Е-пошта
              <input name="email" type="email" required className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3.5 outline-none focus:border-[#28C5F5]" />
            </label>
            <button className="mt-5 w-full rounded-xl bg-[#07172B] py-3.5 font-semibold text-white">Испрати линк</button>
          </>
        )}
        <Link href="/login" className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-slate-600">
          <ArrowLeft size={16} /> Назад на најава
        </Link>
      </form>
    </main>
  );
}
