"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { getDictionary, normalizeLocale, type Dictionary, type Locale } from "./index";

interface AppPreferencesContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: Dictionary;
  theme: "light" | "dark";
  toggleTheme: () => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

function readInitialLocale(): Locale {
  if (typeof document === "undefined") return "mk";
  const match = document.cookie.match(/(?:^|;\s*)cos_locale=(mk|en)/);
  return normalizeLocale(match?.[1]);
}

function readInitialTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  const saved = window.localStorage.getItem("cos_theme");
  return saved === "dark" ? "dark" : "light";
}

export function AppPreferencesProvider({
  initialLocale = "mk",
  children,
}: {
  initialLocale?: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const cookieLocale = readInitialLocale();
      setLocaleState((prev) => (cookieLocale === prev ? prev : cookieLocale));
      const savedTheme = readInitialTheme();
      setTheme(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme === "dark");
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  function setLocale(next: Locale) {
    setLocaleState(next);
    document.cookie = `cos_locale=${next}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
  }

  function toggleTheme() {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      window.localStorage.setItem("cos_theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }

  return (
    <AppPreferencesContext.Provider
      value={{
        locale,
        setLocale,
        t: getDictionary(locale),
        theme,
        toggleTheme,
      }}
    >
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    return {
      locale: "mk" as Locale,
      setLocale: () => {},
      t: getDictionary("mk"),
      theme: "light" as const,
      toggleTheme: () => {},
    };
  }
  return ctx;
}
