// Reusable zod pieces shared by every module's schemas.ts.
import { z } from "zod";
import { toPaisa } from "./money";

export const ymdString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
export const monthString = z.string().regex(/^\d{4}-\d{2}$/, "Use the format YYYY-MM");

/** A taka amount sent as a number or text → paisa bigint. Rejects negatives (and zero unless allowed). */
export function money(opts: { allowZero?: boolean } = {}) {
  return z.union([z.number(), z.string()]).transform((value, ctx) => {
    try {
      const paisa = toPaisa(value);
      if (paisa < 0n || (!opts.allowZero && paisa === 0n)) throw new Error();
      return paisa;
    } catch {
      ctx.addIssue({ code: "custom", message: "Amount must be a positive number in taka (max 2 decimals)" });
      return z.NEVER;
    }
  });
}
