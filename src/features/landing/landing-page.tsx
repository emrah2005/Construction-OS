import Link from "next/link";
import Image from "next/image";
import { connection } from "next/server";
import {
  Building2,
  ClipboardCheck,
  Clock3,
  FileText,
  Receipt,
  ShieldCheck,
  Smartphone,
  Users,
  WalletCards,
} from "lucide-react";

const features = [
  {
    icon: Clock3,
    title: "GPS присутност",
    text: "Clock-in/out само од зададената локација, со геозона, паузи и фото доказ.",
  },
  {
    icon: ClipboardCheck,
    title: "Задачи и надзор",
    text: "Доделување задачи, рокови, коментари, фотографии и телефон на надлежен.",
  },
  {
    icon: FileText,
    title: "Дневни извештаи",
    text: "Извештаи од терен со описи, завршени задачи и објекти.",
  },
  {
    icon: Receipt,
    title: "Трошоци и материјали",
    text: "Материјали, гориво и сервис на машини по проект и месец.",
  },
  {
    icon: WalletCards,
    title: "Платен список",
    text: "Автоматска пресметка од часови, PDF за сметководител и преглед за работник.",
  },
  {
    icon: Users,
    title: "Екипа и проекти",
    text: "Вработени, проекти, градишта и улоги на еден простор.",
  },
];

const steps = [
  {
    title: "Регистрирајте го бизнисот",
    text: "Креирајте компанија за помалку од 2 минути и станете сопственик.",
  },
  {
    title: "Додадете екипа и проекти",
    text: "Вработени, проекти, градишта, задачи и дневници.",
  },
  {
    title: "Работниците clock-in со GPS",
    text: "Присутност, задачи, извештаи и проценка на плата од телефон.",
  },
];

export async function LandingPage() {
  await connection();
  return (
    <main className="min-h-screen bg-[#F5F7FA] text-[#07172B]">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 lg:px-8">
          <Link href="/" className="flex items-center gap-3 font-semibold">
            <Image
              src="/logo.png"
              alt="Construction OS"
              width={40}
              height={40}
              className="size-10 rounded-xl"
              priority
            />
            <span className="leading-tight">
              <span className="block text-sm font-bold">Construction OS</span>
              <span className="block text-[11px] font-medium text-slate-400">SaaS за градежни компании</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-semibold text-slate-600 md:flex">
            <a href="#features" className="hover:text-[#0B91B6]">Функции</a>
            <a href="#how" className="hover:text-[#0B91B6]">Како работи</a>
            <a href="#pricing" className="hover:text-[#0B91B6]">Цени</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Најава
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-[#07172B] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#102A46]"
            >
              Регистрација
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#07172B] text-white">
        <div className="pointer-events-none absolute inset-0 opacity-30">
          <div className="absolute -left-24 top-10 size-72 rounded-full bg-[#28C5F5]/20 blur-3xl" />
          <div className="absolute right-0 top-24 size-80 rounded-full bg-[#0B91B6]/20 blur-3xl" />
        </div>
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-24">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#28C5F5]">
              <ShieldCheck size={14} />
              Многу компании · една платформа
            </p>
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
              Сите операции на градилиштето на едно место.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">
              Присутност со GPS геозона, задачи, дневни извештаи, трошоци, материјали и платен список — за сопственици, администратори и работници.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="rounded-xl bg-[#28C5F5] px-5 py-3.5 font-semibold text-[#07172B] transition hover:bg-[#1ab5e6]"
              >
                Регистрирај бизнис
              </Link>
              <Link
                href="/login"
                className="rounded-xl border border-white/20 px-5 py-3.5 font-semibold text-white transition hover:bg-white/10"
              >
                Најави се
              </Link>
            </div>
            <div className="mt-10 grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { icon: Clock3, label: "GPS clock-in" },
                { icon: ClipboardCheck, label: "Задачи" },
                { icon: Receipt, label: "Трошоци" },
                { icon: WalletCards, label: "Плати" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                    <Icon className="mx-auto text-[#28C5F5]" size={18} />
                    <p className="mt-2 text-xs font-semibold text-slate-200">{item.label}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <div className="rounded-2xl border border-white/10 bg-white/10 p-4 shadow-2xl backdrop-blur">
              <div className="rounded-xl bg-white p-5 text-[#07172B]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Контролна табла</p>
                    <p className="mt-1 text-lg font-bold">Градба Инвест ДООЕЛ</p>
                  </div>
                  <span className="grid size-10 place-items-center rounded-xl bg-[#28C5F5] text-[#07172B]"><Building2 size={20} /></span>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-3">
                  {[
                    { label: "На работа", value: "27" },
                    { label: "Задачи", value: "18" },
                    { label: "Плати", value: "1,28 м." },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-lg bg-[#F5F7FA] p-3">
                      <p className="text-[11px] font-semibold uppercase text-slate-400">{stat.label}</p>
                      <p className="mt-1 text-xl font-bold">{stat.value}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 space-y-2">
                  {[
                    { name: "Марко Петровски", meta: "Карпош 4 · Ламела Б", status: "На работа" },
                    { name: "Илија Спасов", meta: "Аеродром БЦ · Темели", status: "На работа" },
                    { name: "Филип Алексов", meta: "Аеродром БЦ · Ископ", status: "Во зона" },
                  ].map((row) => (
                    <div key={row.name} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                      <div>
                        <p className="font-semibold">{row.name}</p>
                        <p className="text-xs text-slate-400">{row.meta}</p>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{row.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 left-5 rounded-xl border border-white/10 bg-[#102A46] px-4 py-3 text-sm shadow-xl">
              <p className="flex items-center gap-2 font-semibold"><Smartphone size={16} className="text-[#28C5F5]" /> Мобилна верзија за работници</p>
              <p className="mt-1 text-xs text-slate-300">Clock-in, задачи, извештај и плата од телефон.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-16 lg:px-8 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#0B91B6]">Функции</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Сè што му треба на градежна компанија</h2>
          <p className="mt-4 text-slate-600">Од терен до сметководство — без папир и без хаос.</p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#28C5F5]">
                <span className="grid size-11 place-items-center rounded-xl bg-[#07172B] text-[#28C5F5]"><Icon size={20} /></span>
                <h3 className="mt-4 font-bold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{feature.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section id="how" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 lg:px-8 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#0B91B6]">Како работи</p>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Започнете за 3 чекори</h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <div key={step.title} className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-[#28C5F5] text-[#07172B] font-bold">{index + 1}</span>
                <h3 className="mt-4 font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 lg:px-8 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#0B91B6]">Видео</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Видете како работи</h2>
          <p className="mt-4 text-slate-600">Краток преглед на платформата — од clock-in до платен список.</p>
        </div>
        <div className="mt-10 overflow-hidden rounded-3xl border border-slate-200 bg-[#07172B] shadow-xl">
          <video
            src="/videos/showcase.mp4"
            autoPlay
            muted
            loop
            playsInline
            controls
            preload="auto"
            className="aspect-video w-full"
          />
        </div>
      </section>

      <section id="pricing" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#0B91B6]">Цени</p>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">1 месец бесплатно, потоа едноставно</h2>
            <p className="mt-4 text-slate-600">Без картичка за пробниот период. Платете само кога ќе продолжите.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border-2 border-[#28C5F5] bg-[#F0FAFF] p-6">
              <p className="text-sm font-semibold text-slate-500">Месечно</p>
              <p className="mt-2 text-4xl font-bold text-[#07172B]">€15<span className="text-base font-medium text-slate-500">/мес</span></p>
              <ul className="mt-4 space-y-2 text-sm text-slate-600">
                <li>• Сите функции</li>
                <li>• Неограничени работници и проекти</li>
                <li>• GPS присутност и геозона</li>
                <li>• Платен список и извештаи</li>
              </ul>
              <Link href="/register" className="mt-6 block rounded-xl bg-[#07172B] px-5 py-3 text-center text-sm font-semibold text-white hover:bg-[#102A46]">
                Започни бесплатно
              </Link>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-6">
              <p className="text-sm font-semibold text-slate-500">Годишно</p>
              <p className="mt-2 text-4xl font-bold text-[#07172B]">€150<span className="text-base font-medium text-slate-500">/год</span></p>
              <p className="mt-1 text-xs font-semibold text-emerald-600">Заштедувате €30 (2 месеци бесплатно)</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-600">
                <li>• Сите функции</li>
                <li>• Неограничени работници и проекти</li>
                <li>• GPS присутност и геозона</li>
                <li>• Платен список и извештаи</li>
              </ul>
              <Link href="/register" className="mt-6 block rounded-xl border border-[#07172B] px-5 py-3 text-center text-sm font-semibold text-[#07172B] hover:bg-white">
                Започни бесплатно
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="cta" className="mx-auto max-w-6xl px-4 py-16 lg:px-8 lg:py-24">
        <div className="relative overflow-hidden rounded-3xl bg-[#07172B] px-6 py-12 text-center text-white sm:px-12">
          <div className="pointer-events-none absolute inset-0 opacity-30">
            <div className="absolute -right-20 -top-20 size-72 rounded-full bg-[#28C5F5]/20 blur-3xl" />
            <div className="absolute -bottom-24 left-10 size-72 rounded-full bg-[#0B91B6]/20 blur-3xl" />
          </div>
          <div className="relative">
            <h2 className="text-3xl font-bold sm:text-4xl">Подгответе ја вашата компанија за терен</h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-300">Регистрирајте бизнис, додадете работници и добијте GPS присутност, задачи и платен список веднаш.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/register" className="rounded-xl bg-[#28C5F5] px-6 py-3.5 font-semibold text-[#07172B] hover:bg-[#1ab5e6]">
                Регистрирај бесплатно
              </Link>
              <Link href="/login" className="rounded-xl border border-white/20 px-6 py-3.5 font-semibold text-white hover:bg-white/10">
                Веќе имате сметка?
              </Link>
            </div>
            <p className="mt-6 text-xs text-slate-400">MKD · Europe/Skopje · Мобилно-friendly</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row lg:px-8">
          <p className="flex items-center gap-2 font-semibold text-[#07172B]"><Image src="/logo.png" alt="Construction OS" width={32} height={32} className="size-8 rounded-lg" /> Construction OS</p>
          <p>© {new Date().getFullYear()} Construction OS. Сите права задржани.</p>
        </div>
      </footer>
    </main>
  );
}
