// Reusable zod pieces shared by every module's schemas.ts.
import { z } from "zod";
import { toPaisa } from "./money";

export const ymdString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
export const monthString = z.string().regex(/^\d{4}-\d{2}$/, "Use the format YYYY-MM");

/** A new password (sign-up, Settings): 8–72 characters with at least one letter and one number.
 *  Only the seeded demo accounts use the short "0000" (prisma/seed.ts); nobody can choose it. */
export const newPassword = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72)
  .regex(/[A-Za-z]/, "Use at least one letter")
  .regex(/\d/, "Use at least one number");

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
