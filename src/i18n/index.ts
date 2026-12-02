import mk from "./mk.json";
import en from "./en.json";

export type Locale = "mk" | "en";
export type Dictionary = typeof mk;

const dictionaries: Record<Locale, Dictionary> = { mk, en };

export function normalizeLocale(value: string | null | undefined): Locale {
  return value === "en" ? "en" : "mk";
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? mk;
}

export function translateStatus(status: string, locale: Locale = "mk"): string {
  const dict = getDictionary(locale);
  return (dict.status as Record<string, string>)[status] ?? status;
}
