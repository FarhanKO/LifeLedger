// Tiny fetch wrapper used by client components to call our own REST API.
// The browser sends the session cookie automatically, so no token is needed here.
export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const issues = (data.issues as { field: string; message: string }[] | undefined)?.map((i) => `${i.field}: ${i.message}`).join(" · ");
    throw new Error(issues || data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
