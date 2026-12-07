"use client";
// Opens the browser's print dialog (save as PDF works too).
import { Button } from "@/components/ui/primitives";

export function PrintButton() {
  return <Button variant="primary" icon="printer" onClick={() => window.print()}>Print or save as PDF</Button>;
}
