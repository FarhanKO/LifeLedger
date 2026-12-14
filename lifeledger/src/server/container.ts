// Composition root: connects modules through the in-process event bus.
// src/instrumentation.ts imports it once when the server starts, so every route (and every cron job)
// gets the real-time risk check without importing anything itself.
// Listeners are registered by name, so loading this file again (development reloads) replaces them instead of doubling them.
import { subscribe } from "@/server/infra/events";
import * as alerts from "@/server/modules/alerts/service";

subscribe("alerts", async (event) => {
  // A new expense may be unusually large or push the month's budget over → raise an alert right away.
  if (event.name === "transaction.recorded") await alerts.checkTransaction(event.userId, event.transactionId);
  // A deleted expense takes its "large transaction" alert with it.
  if (event.name === "transaction.deleted") await alerts.forgetTransaction(event.userId, event.transactionId);
});

export const wired = true;
