// POST /api/auth/google/mock — the /mock-google page's "Continue" button (SSO_MODE mock only).
// Like Google, it answers with a redirect to our callback carrying a one-time code and the same state.
import { ApiError, handle } from "@/server/core/http";
import { mockCode, ssoMode } from "@/server/infra/sso";
import { mockGoogleSchema } from "@/server/modules/accounts/schemas";
import { redirect } from "../shared";

export const POST = handle(async (req) => {
  if (ssoMode() !== "mock") throw new ApiError(404, "Not found");
  const form = mockGoogleSchema.parse(Object.fromEntries(await req.formData()));
  const code = await mockCode(form.email, form.name);
  // 303 so the browser follows with a GET, as it would after Google's consent screen.
  return redirect(`/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(form.state)}`, [], 303);
});
