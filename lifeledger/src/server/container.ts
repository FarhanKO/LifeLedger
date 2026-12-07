// Composition root: connects modules through the in-process event bus. It is imported (for its side effect)
// by the routes that record money, so every new transaction gets the real-time risk check.
// The listeners are registered once even though Next.js may load this file many times in development.
import { subscribe } from "@/server/infra/events";
import * as alerts from "@/server/modules/alerts/service";

const registry = globalThis as unknown as { lifeledgerWired?: boolean };

if (!registry.lifeledgerWired) {
  registry.lifeledgerWired = true;
  subscribe(async (event) => {
    // A new expense may be unusually large or push the month's budget over → raise an alert right away.
    if (event.name === "transaction.recorded") await alerts.checkTransaction(event.userId, event.transactionId);
  });
}

export const wired = true;
