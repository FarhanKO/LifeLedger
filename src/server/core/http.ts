// Small helpers shared by every REST route handler.
import { ZodError } from "zod";

/** Throw this from anywhere in a request to send a clean JSON error with a status code. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const notFound = (what: string) => new ApiError(404, `${what} not found`);

/** JSON response. BigInt can't be JSON-encoded, so any stray paisa value is sent as taka. */
export function json(data: unknown, status = 200): Response {
  const body = JSON.stringify(data, (_key, value) => (typeof value === "bigint" ? Number(value) / 100 : value));
  return new Response(body, { status, headers: { "Content-Type": "application/json" } });
}

/** Wraps a route handler so validation errors → 400, ApiError → its status, anything else → 500. */
export function handle<Ctx>(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof ZodError) {
        const issues = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
        return json({ error: "Validation failed", issues }, 400);
      }
      if (err instanceof ApiError) return json({ error: err.message, details: err.details }, err.status);
      console.error(err);
      return json({ error: "Internal server error" }, 500);
    }
  };
}

/** Reads a JSON body, or fails with 400 instead of crashing on bad JSON. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON");
  }
}

/** URL query string → plain object, ready for a zod schema. */
export function readQuery(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.url).searchParams.entries());
}
