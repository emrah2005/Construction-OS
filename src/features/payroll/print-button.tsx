"use client";

import { Printer } from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { Button } from "@/components/ui/primitives";

export function PrintButton() {
  const { locale } = usePreferences();
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      <Printer size={16} />
      {locale === "mk" ? "Печати" : "Print"}
    </Button>
  );
}
