import "server-only";
import crypto from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generates a cryptographically random invitation code in the format SANTA26-XXXX-XXXX.
 * Uses unambiguous uppercase alphanumeric characters.
 */
export function generateInvitationCode(): {
  plainCode: string;
  prefix: string;
} {
  const bytes = crypto.randomBytes(8);
  let body = "";
  for (let i = 0; i < 8; i++) {
    body += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  const plainCode = `SANTA26-${body.slice(0, 4)}-${body.slice(4, 8)}`;
  return {
    plainCode,
    prefix: plainCode.slice(0, 12),
  };
}

/**
 * Normalizes user-entered invitation codes before hashing.
 */
export function normalizeInvitationCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Computes a deterministic HMAC-SHA256 digest of an invitation code.
 * Only the digest is persisted in PostgreSQL (`invitation_codes.code_hash`).
 */
export function hashInvitationCode(rawCode: string): string {
  const pepper =
    process.env.INVITE_CODE_PEPPER ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "secret-santa-2026-dev-fallback-pepper-change-in-prod";

  const normalized = normalizeInvitationCode(rawCode);
  return crypto
    .createHmac("sha256", pepper)
    .update(normalized)
    .digest("hex");
}

/**
 * Constant-time string comparison for cron secrets and tokens.
 * Uses keyed HMAC digests so inputs of different lengths still compare in fixed time.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const key = crypto.randomBytes(32);
  const digestA = crypto.createHmac("sha256", key).update(a, "utf8").digest();
  const digestB = crypto.createHmac("sha256", key).update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}
