// Where each role lands after logging in (used by the login API, the proxy and "/").
export function homeFor(role: string): string {
  if (role === "ADMIN") return "/admin";
  if (role === "COUNSELLOR") return "/counsellor";
  return "/dashboard";
}
