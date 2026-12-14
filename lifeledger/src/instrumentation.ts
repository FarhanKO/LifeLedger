// Next.js runs register() once when a server instance starts (dev server, `next start`, each Vercel function).
// It wires the event bus listeners (src/server/container.ts) before any request is handled.
export async function register() {
  // The bus is used only by Node.js route handlers, not by the edge proxy.
  if (process.env.NEXT_RUNTIME === "nodejs") await import("@/server/container");
}
