// In-process event bus. Modules announce what happened ("transaction.recorded", "bill.paid")
// and other modules (budget, alerts, insights) subscribe in src/server/container.ts.

export type AppEvent =
  | { name: "transaction.recorded"; userId: string; transactionId: string }
  | { name: "transaction.deleted"; userId: string; transactionId: string }
  | { name: "bill.paid"; userId: string; billId: string; transactionId: string };

type Handler = (event: AppEvent) => void | Promise<void>;

const handlers: Handler[] = [];

export function subscribe(handler: Handler) {
  handlers.push(handler);
}

export async function emit(event: AppEvent) {
  for (const handler of handlers) {
    try {
      await handler(event);
    } catch (err) {
      // A failing listener must never break the request that emitted the event.
      console.error(`event ${event.name} listener failed`, err);
    }
  }
}
