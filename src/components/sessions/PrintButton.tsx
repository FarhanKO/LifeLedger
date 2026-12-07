"use client";
// Opens the browser's print dialog (where "Save as PDF" is one of the printers).
export function PrintButton() {
  return <button onClick={() => window.print()} className="rounded-[14px] bg-ink px-4 py-2 text-sm font-semibold text-white">Print / Save as PDF</button>;
}
