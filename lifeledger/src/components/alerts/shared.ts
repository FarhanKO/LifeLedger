// Shared by the alert bell, its popup and the /alerts page.
import type * as alertService from "@/server/modules/alerts/service";
import type { Tone } from "@/components/ui/primitives";

/** What GET /api/alerts returns (the service's list()). */
export type AlertsData = Awaited<ReturnType<typeof alertService.list>>;
export type AlertSegment = AlertsData["segments"][number];

/** Fired after an alert is read, dismissed or found, so every bell on screen re-counts its badge. */
export const ALERTS_CHANGED = "alerts-changed";
export const announceAlertsChanged = () => window.dispatchEvent(new Event(ALERTS_CHANGED));

/** Coloured square behind a section's icon (same colours as the chips). */
export const TILE: Record<Tone, string> = {
  neutral: "bg-card text-nav", blue: "bg-blue-bg text-blue", green: "bg-green-bg text-green", amber: "bg-amber-bg text-amber",
  red: "bg-red-bg text-red", violet: "bg-violet-bg text-violet", ink: "bg-ink text-white",
};

export const SEVERITY: Record<string, { tone: Tone; label: string }> = {
  CRITICAL: { tone: "red", label: "Urgent" }, WARNING: { tone: "amber", label: "Warning" }, INFO: { tone: "blue", label: "Info" },
};
