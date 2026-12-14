// GET /api/settings/export?format=json|csv — "Download my data" (JSON, everything) or transactions as CSV.
// Sent as a file download (Content-Disposition: attachment), not as a JSON API response.
import { handle, readQuery } from "@/server/core/http";
import { requireUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";
import { exportQuerySchema } from "@/server/modules/settings/schemas";

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const { format } = exportQuerySchema.parse(readQuery(req));
  const file = format === "csv" ? await settings.exportCsv(user.id) : await settings.exportJson(user.id);
  return new Response(file.body, {
    headers: { "Content-Type": file.contentType, "Content-Disposition": `attachment; filename="${file.fileName}"`, "Cache-Control": "no-store" },
  });
});
