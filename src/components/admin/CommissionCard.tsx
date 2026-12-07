"use client";
// Admin: the platform commission taken from each paid consultation (0–50%). Earlier payments keep their rate.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { inputClass } from "@/components/ui/Modal";
import { Button, Card } from "@/components/ui/primitives";

export function CommissionCard({ current }: { current: number }) {
  const router = useRouter();
  const [pct, setPct] = useState(String(current));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setMessage("");
    try {
      const r = await api<{ note: string }>("/api/admin/settings", { method: "PATCH", body: { commissionPct: Number(pct) } });
      setMessage(r.note);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Card>
      <h2 className="text-lg font-semibold">Consultation commission</h2>
      <p className="text-xs text-secondary">Taken from each SSLCommerz payment; the counsellor earns the rest.</p>
      <form onSubmit={save} className="mt-3 flex flex-wrap items-center gap-2">
        <input className={`${inputClass} !w-24`} inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value.replace(/\D/g, ""))} aria-label="Commission percent" />
        <span className="text-sm text-secondary">%</span>
        <Button variant="primary" size="sm" disabled={pct === "" || Number(pct) === current}>Save</Button>
      </form>
      {error && <p className="mt-3 rounded-[12px] bg-red-bg px-3 py-2 text-sm text-red">{error}</p>}
      {message && <p className="mt-3 rounded-[12px] bg-green-bg px-3 py-2 text-sm text-green">{message}</p>}
    </Card>
  );
}
