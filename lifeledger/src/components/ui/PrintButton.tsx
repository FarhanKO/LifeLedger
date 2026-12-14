"use client";
// Opens the browser's print dialog ("Save as PDF" is one of the printers). Used by the tax report and payment receipts.
import { Button } from "@/components/ui/primitives";

export function PrintButton() {
  return <Button variant="primary" icon="printer" onClick={() => window.print()}>Print or save as PDF</Button>;
}
