// Judge invite tokens, server side. A plain module, deliberately not "use server":
// it must never be an endpoint of its own.
// Design: docs/superpowers/specs/2026-12-06-judge-invites-design.md §5

import { randomBytes } from "crypto";
import { hashToken } from "@/app/forge/lib/token";

/** A new link token (32 random bytes, base64url) and the sha256 hex that lookups filter on. */
export function newInviteToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

/** What `token_hash` holds for this token. */
export function inviteTokenHash(token: string): string {
  return hashToken(token);
}
