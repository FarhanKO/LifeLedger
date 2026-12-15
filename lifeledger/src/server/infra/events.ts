// In-process event bus. Modules announce what happened ("transaction.recorded", "transaction.deleted")
// and other modules (alerts) subscribe in src/server/container.ts, which src/instrumentation.ts loads at start-up.
// A bill payment is recorded through the tracker, so it arrives here as "transaction.recorded" too.

export type AppEvent =
  | { name: "transaction.recorded"; userId: string; transactionId: string }
  | { name: "transaction.deleted"; userId: string; transactionId: string }
  // A dated plan changed: goal, life event, festival or IOU (created, edited, paid into, settled or deleted).
  | { name: "plans.changed"; userId: string };

type Handler = (event: AppEvent) => void | Promise<void>;

// Listeners by name, kept on globalThis so every copy of this file (Next.js may bundle it more than once,
// and reloads it in development) shares one registry.
const registry = globalThis as unknown as { lifeledgerHandlers?: Map<string, Handler> };
const handlers = (registry.lifeledgerHandlers ??= new Map());

/** Registers the listener called `name`. Registering the same name again (a reload) replaces it, never adds a copy. */
export function subscribe(name: string, handler: Handler) {
  handlers.set(name, handler);
}

export async function emit(event: AppEvent) {
  for (const handler of handlers.values()) {
    try {
      await handler(event);
    } catch (err) {
      // A failing listener must never break the request that emitted the event.
      console.error(`event ${event.name} listener failed`, err);
    }
  }
}
