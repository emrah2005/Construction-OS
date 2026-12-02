"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { formatMkd } from "@/lib/calculations/payroll";
import type { PayrollRecord } from "./types";

export function PayrollPdfButton({
  companyName,
  periodMonth,
  records,
}: {
  companyName: string;
  periodMonth: string;
  records: PayrollRecord[];
}) {
  const [busy, setBusy] = useState(false);

  async function handleDownload() {
    setBusy(true);
    try {
      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const autoTable =
        (autoTableModule as { default?: unknown }).default ??
        (autoTableModule as { autoTable?: unknown }).autoTable;

      const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
      const generatedAt = new Intl.DateTimeFormat("mk-MK", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "Europe/Skopje",
      }).format(new Date());

      doc.setFontSize(16);
      doc.setTextColor(7, 23, 43);
      doc.text("ПЛАТЕН СПИСОК", 40, 42);
      doc.setFontSize(10);
      doc.setTextColor(80, 80, 80);
      doc.text(companyName, 40, 60);
      doc.text(`Период: ${periodMonth}`, 40, 74);
      doc.text(`Генерирано: ${generatedAt}`, 40, 88);

      const body = records.map((record) => [
        record.employee_code,
        record.employee_name,
        record.worked_days.toFixed(2),
        record.worked_hours.toFixed(2),
        record.overtime_hours.toFixed(2),
        record.daily_rate_snapshot == null ? "—" : formatMkd(record.daily_rate_snapshot, "mk"),
        formatMkd(record.gross_amount, "mk"),
        formatMkd(record.net_amount, "mk"),
        formatMkd(record.paid_amount, "mk"),
      ]);

      const totals = records.reduce(
        (acc, record) => ({
          days: acc.days + record.worked_days,
          hours: acc.hours + record.worked_hours,
          overtime: acc.overtime + record.overtime_hours,
          gross: acc.gross + record.gross_amount,
          net: acc.net + record.net_amount,
          paid: acc.paid + record.paid_amount,
        }),
        { days: 0, hours: 0, overtime: 0, gross: 0, net: 0, paid: 0 },
      );

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (autoTable as any)(doc, {
        startY: 105,
        head: [["Код", "Вработен", "Дени", "Часови", "Прекувремени", "Дневница", "Бруто", "Нето", "Исплатено"]],
        body,
        foot: [[
          "",
          "Вкупно",
          totals.days.toFixed(2),
          totals.hours.toFixed(2),
          totals.overtime.toFixed(2),
          "",
          formatMkd(totals.gross, "mk"),
          formatMkd(totals.net, "mk"),
          formatMkd(totals.paid, "mk"),
        ]],
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [7, 23, 43], textColor: 255, fontStyle: "bold" },
        footStyles: { fillColor: [226, 232, 240], textColor: [7, 23, 43], fontStyle: "bold" },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: 40, right: 40 },
      });

      const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120;
      doc.setFontSize(10);
      doc.setTextColor(60, 60, 60);
      doc.text("Сопственик: ____________________", 40, finalY + 36);
      doc.text("Сметководител: ____________________", 320, finalY + 36);

      doc.save(`platni-spisok-${periodMonth}.pdf`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="secondary" onClick={handleDownload} disabled={busy}>
      <FileDown size={16} />
      {busy ? "Се генерира…" : "PDF"}
    </Button>
  );
}
