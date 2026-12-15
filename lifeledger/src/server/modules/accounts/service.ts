// Accounts service (common workflow): log in with a password, sign up, and "Continue with Google".
// Every path ends in the same signed session token (core/token.ts); routes only set it as a cookie.
import bcrypt from "bcryptjs";
import type { User } from "@/generated/prisma/client";
import { homeFor } from "@/server/core/home";
import { ApiError } from "@/server/core/http";
import { signToken } from "@/server/core/token";
import type { GoogleProfile } from "@/server/infra/sso";
import * as counsellors from "@/server/modules/counsellors/service";
import * as settings from "@/server/modules/settings/service";
import * as repo from "./repo";
import { afterWrongPassword, decideGoogleSignIn, lockMinutesLeft } from "./rules";
import type { LoginInput, RegisterInput } from "./schemas";

export type Session = { token: string; home: string; user: { id: string; name: string; email: string; role: string } };

/** A returning USER lands on the start page they picked in Settings (Dashboard by default). */
async function homeOf(user: User) {
  return user.role === "USER" ? settings.startPageFor(user.id) : homeFor(user.role);
}

async function sessionFor(user: User, home?: string): Promise<Session> {
  home ??= await homeOf(user);
  const token = await signToken({ id: user.id, role: user.role, name: user.name, version: user.sessionVersion });
  return { token, home, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

export async function login(input: LoginInput): Promise<Session> {
  // The real clock, not now(): with SIM_TIME pinning "today" for demos, a lock would never run out.
  const at = new Date();
  const user = await repo.findByEmail(input.email.toLowerCase());
  const wait = user ? lockMinutesLeft(user.lockedUntil, at) : 0;
  if (wait > 0) throw new ApiError(429, `Too many wrong passwords. Try again in ${wait} minute${wait === 1 ? "" : "s"}.`);
  if (user && !user.passwordHash) throw new ApiError(401, "This account was made with Google. Use “Continue with Google” to log in.");
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash!))) {
    if (user) await repo.saveFailedLogins(user.id, afterWrongPassword(user.failedLogins, at));
    throw new ApiError(401, "Wrong email or password");
  }
  if (user.failedLogins > 0 || user.lockedUntil) await repo.saveFailedLogins(user.id, { failedLogins: 0, lockedUntil: null });
  return sessionFor(user);
}

export async function register(input: RegisterInput): Promise<Session> {
  const email = input.email.toLowerCase();
  if (await repo.findByEmail(email)) throw new ApiError(409, "An account with this email already exists");
  const user = await repo.createUser({ name: input.name, email, phone: input.phone, role: input.role, passwordHash: await bcrypt.hash(input.password, 10) });
  if (input.role === "COUNSELLOR" && input.application) await counsellors.apply(user, input.application);
  // A new user starts with the life-stage assessment; a counsellor sees their (pending) desk.
  return sessionFor(user, user.role === "COUNSELLOR" ? "/counsellor" : "/onboarding");
}

/** Thrown when Google sign-in is refused; `code` becomes /login?error=<code>. */
export class GoogleSignInError extends Error {
  constructor(public code: "unverified" | "conflict") {
    super(code);
  }
}

/**
 * Signs in (or signs up) with a Google profile. A brand-new account is always a USER with no password
 * and starts with onboarding; counsellors apply through the normal sign-up form (it needs their credentials),
 * and can link Google to that account afterwards by using the same email.
 */
export async function googleSignIn(profile: GoogleProfile): Promise<Session> {
  const email = profile.email.toLowerCase();
  const decision = decideGoogleSignIn(profile, await repo.findByGoogleId(profile.googleId), await repo.findByEmail(email));

  if (decision.kind === "reject") throw new GoogleSignInError(decision.reason);
  if (decision.kind === "sign-in") return sessionFor((await repo.findById(decision.userId))!);
  if (decision.kind === "link") return sessionFor(await repo.linkGoogle(decision.userId, profile.googleId));

  const user = await repo.createUser({ name: profile.name.slice(0, 60), email, googleId: profile.googleId, role: "USER" });
  return sessionFor(user, "/onboarding");
}
