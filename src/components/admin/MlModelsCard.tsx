"use client";
// Admin · the machine-learning model card (Member 1 · Farhan): what the models were trained on, their weights,
// how well they did on households they never saw, and buttons to retrain (POST /api/ml/train).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";
import { Button, Card, Chip, Notice } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/useAction";
import type * as mlService from "@/server/modules/ml/service";

type ModelCard = Awaited<ReturnType<typeof mlService.modelCard>>;

const TITLES: Record<string, string> = {
  "spend-forecast-1": "Spending forecast · this month (ridge regression)",
  "spend-forecast-2": "Spending forecast · next month (ridge regression)",
  "overspend-risk": "Overspend risk (logistic regression)",
};

/** The test results in plain words. */
function resultText(m: ModelCard["models"][number]) {
  const r = m.metrics as Record<string, number>;
  return m.kind === "ridge"
    ? `Off by ${r.errorPct}% on average (a plain 3-month average: ${r.averageErrorPct}%, last month: ${r.lastMonthErrorPct}%) on ${r.testRows.toLocaleString("en-US")} test months`
    : `AUC ${r.auc} · ${r.accuracyPct}% correct · ${r.overspendRatePct}% of test months overspent (${r.testRows.toLocaleString("en-US")} test months)`;
}

export function MlModelsCard({ card }: { card: ModelCard }) {
  const router = useRouter();
  const [done, setDone] = useState("");
  const { run, busy, error } = useAction();
  const retrain = (rebuildDataset: boolean) =>
    run(() => api<{ models: unknown[] }>("/api/ml/train", { body: { rebuildDataset } }), () => { setDone(rebuildDataset ? "Dataset rebuilt and models retrained." : "Models retrained."); router.refresh(); });

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Machine-learning models</h2>
        <Chip tone="violet" dot>{card.households.toLocaleString("en-US")} households · {card.months.toLocaleString("en-US")} months</Chip>
      </div>
      <p className="mt-1 text-xs leading-5 text-secondary">{card.source}: {card.calibration}. Every fifth household is kept out of training to test the models.</p>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {card.models.map((m) => (
          <div key={m.name} className="rounded-inner bg-white p-4">
            <p className="text-sm font-semibold">{TITLES[m.name] ?? m.name}</p>
            <p className="mt-1 text-xs text-secondary">{m.rows.toLocaleString("en-US")} training rows · trained {new Date(m.trainedAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" })}</p>
            <p className="mt-2 text-xs leading-5 text-nav">{resultText(m)}</p>
            <ul className="mt-3 space-y-1">
              {m.weights.map((w) => (
                <li key={w.feature} className="flex justify-between gap-2 text-xs"><span className="text-nav">{w.label}</span><b className="num">{w.weight > 0 ? "+" : ""}{w.weight}</b></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {card.models.length === 0 && <p className="mt-3 text-sm text-secondary">No model has been trained yet.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" icon="refresh" disabled={busy} onClick={() => retrain(false)}>Retrain models</Button>
        <Button variant="secondary" disabled={busy} onClick={() => retrain(true)}>Rebuild dataset &amp; retrain</Button>
      </div>
      <Notice className="mt-2">{error}</Notice>
      <Notice tone="green" className="mt-2">{done}</Notice>
    </Card>
  );
}
