import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  generateDerangementPairs,
  validateAssignments,
} from "@/lib/santa-algorithm";
import {
  generateInvitationCode,
  hashInvitationCode,
  normalizeInvitationCode,
  timingSafeEqualStrings,
} from "@/lib/crypto";
import { checkMemoryRateLimit } from "@/lib/rate-limit";
import {
  buildParticipantInviteEmailText,
  computeInviteCodeExpiry,
  deriveFirstNameFromEmail,
  getAvatarUrl,
  getDefaultAvatarUrl,
  sanitizeRedirectPath,
} from "@/lib/utils";
import {
  isLocalhostUrl,
  isValidSupabaseApiUrl,
  resolveAppUrlFromEnvAndHost,
} from "@/lib/env";
import { registerSchema } from "@/lib/validations/auth";
import { createEventSchema } from "@/lib/validations/event";
import { redeemInvitationSchema } from "@/lib/validations/invitation";
import { sendAnonymousMessageSchema } from "@/lib/validations/message";
import { updateProfileSchema } from "@/lib/validations/gift";
import { GET as cronRevealGet } from "@/app/api/cron/reveal/route";

describe("Secret Santa Derangement Algorithm", () => {
  it("generates valid 1-to-1 assignments with zero self-matches for 2 to 30 participants", () => {
    for (const size of [2, 3, 10, 25, 30]) {
      const ids = Array.from({ length: size }, (_, i) => `user-${i + 1}`);
      const pairs = generateDerangementPairs(ids);
      const result = validateAssignments(ids, pairs);
      expect(result.valid).toBe(true);
      expect(pairs).toHaveLength(size);
    }
  });

  it("rejects fewer than 2 participants and duplicate participant IDs", () => {
    expect(() => generateDerangementPairs(["only-one"])).toThrow();
    expect(() => generateDerangementPairs(["dup", "dup"])).toThrow();
  });

  it("detects invalid self-assignments and duplicate recipients in validation", () => {
    const selfCheck = validateAssignments(
      ["a", "b"],
      [
        { santaId: "a", recipientId: "a" },
        { santaId: "b", recipientId: "b" },
      ]
    );
    expect(selfCheck.valid).toBe(false);

    const dupCheck = validateAssignments(
      ["a", "b", "c"],
      [
        { santaId: "a", recipientId: "b" },
        { santaId: "b", recipientId: "c" },
        { santaId: "c", recipientId: "c" },
      ]
    );
    expect(dupCheck.valid).toBe(false);

    const swappedCheck = validateAssignments(
      ["a", "b", "c", "d"],
      [
        { santaId: "a", recipientId: "c" },
        { santaId: "b", recipientId: "d" },
        { santaId: "c", recipientId: "a" },
        { santaId: "d", recipientId: "b" },
      ]
    );
    expect(swappedCheck.valid).toBe(true);
  });
});

describe("Invitation Code Cryptography & Hashing", () => {
  it("generates high-entropy formatted codes and deterministic normalized HMAC hashes", () => {
    const first = generateInvitationCode();
    const second = generateInvitationCode();

    expect(first.plainCode).toMatch(/^SANTA26-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(first.plainCode).not.toEqual(second.plainCode);

    const hashA = hashInvitationCode(first.plainCode);
    const hashB = hashInvitationCode(`  ${first.plainCode.toLowerCase()}  `);
    expect(hashA).toEqual(hashB);
    expect(hashA).not.toContain(first.plainCode);
    expect(normalizeInvitationCode(" santa26-abcd-1234 ")).toBe(
      "SANTA26-ABCD-1234"
    );
  });

  it("performs constant-time equality checks for cron secrets", () => {
    expect(timingSafeEqualStrings("Bearer secret123", "Bearer secret123")).toBe(
      true
    );
    expect(timingSafeEqualStrings("Bearer secret123", "Bearer secret124")).toBe(
      false
    );
    expect(timingSafeEqualStrings("short", "much-longer")).toBe(false);
  });
});

describe("Rate Limiting & Redirect Sanitization", () => {
  it("blocks requests exceeding threshold within the active window", () => {
    const key = `test-key-${Date.now()}`;
    expect(checkMemoryRateLimit(key, 3, 60_000).allowed).toBe(true);
    expect(checkMemoryRateLimit(key, 3, 60_000).allowed).toBe(true);
    expect(checkMemoryRateLimit(key, 3, 60_000).allowed).toBe(true);
    const blocked = checkMemoryRateLimit(key, 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("prevents open-redirect attacks on callback and login paths", () => {
    expect(sanitizeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/admin/participants")).toBe(
      "/admin/participants"
    );
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("//evil.com/phish")).toBe("/dashboard");
    expect(sanitizeRedirectPath(undefined)).toBe("/dashboard");
  });

  it("rejects Supabase Dashboard URLs and accepts valid Supabase API URLs", () => {
    expect(
      isValidSupabaseApiUrl(
        "https://supabase.com/dashboard/project/xvaofgrxttsxgxbhbhwu?showConnect=true"
      )
    ).toBe(false);
    expect(isValidSupabaseApiUrl("https://xvaofgrxttsxgxbhbhwu.supabase.co")).toBe(true);
    expect(isValidSupabaseApiUrl(undefined)).toBe(false);
  });

  it("builds default DiceBear bears avatar URLs from full name regardless of stored avatar_url", () => {
    expect(getDefaultAvatarUrl("Sakthivasan M")).toBe(
      "https://api.dicebear.com/11.x/bears/svg?seed=Sakthivasan%20M"
    );
    expect(getAvatarUrl(null, "Asha Nair")).toBe(
      "https://api.dicebear.com/11.x/bears/svg?seed=Asha%20Nair"
    );
    expect(getAvatarUrl("  ", undefined)).toBe(
      "https://api.dicebear.com/11.x/bears/svg?seed=Secret%20Santa"
    );
    expect(
      getAvatarUrl(
        "https://api.dicebear.com/9.x/bears/svg?seed=Old",
        "Asha Nair"
      )
    ).toBe("https://api.dicebear.com/11.x/bears/svg?seed=Asha%20Nair");
  });

  it("derives participant first name from email and formats invite mail", () => {
    expect(deriveFirstNameFromEmail("firstname.lastname@kryptosinfosys.com")).toBe(
      "Firstname"
    );
    expect(deriveFirstNameFromEmail("ragulakash.v@kryptosinfosys.com")).toBe(
      "Ragulakash"
    );
    expect(deriveFirstNameFromEmail("a.smith@kryptosinfosys.com")).toBe(
      "Asmith"
    );

    const mailText = buildParticipantInviteEmailText({
      fullName: "Firstname",
      email: "firstname.lastname@kryptosinfosys.com",
      password: "Welcome@12345",
      inviteCode: "SS26-ABCD1234EFGH",
      loginUrl: "https://example.com/login",
      eventName: "Secret Santa 2026",
    });
    expect(mailText).toContain("Hi Firstname,");
    expect(mailText).toContain("Welcome@12345");
    expect(mailText).toContain("SS26-ABCD1234EFGH");
  });
});

describe("Zod Validation Guards", () => {
  it("enforces password complexity and matching confirmation", () => {
    const weak = registerSchema.safeParse({
      fullName: "Dev User",
      email: "dev@company.com",
      password: "passwordonly",
      confirmPassword: "passwordonly",
    });
    expect(weak.success).toBe(false);

    const valid = registerSchema.safeParse({
      fullName: "Dev User",
      email: "dev@company.com",
      password: "Santa2026Password",
      confirmPassword: "Santa2026Password",
    });
    expect(valid.success).toBe(true);
  });

  it("validates INR gift budget bounds and invitation code format", () => {
    const badBudget = createEventSchema.safeParse({
      name: "Secret Santa",
      minBudgetInr: 600,
      maxBudgetInr: 400,
      startAt: "2026-12-21T09:00",
      revealAt: "2026-12-25T05:30",
    });
    expect(badBudget.success).toBe(false);

    const badInvite = redeemInvitationSchema.safeParse({
      code: "bad code with spaces!",
    });
    expect(badInvite.success).toBe(false);

    const okMsg = sendAnonymousMessageSchema.safeParse({
      eventId: "11111111-1111-4111-8111-111111111111",
      recipientRole: "receiver",
      message: "Hint: I write TypeScript all day!",
    });
    expect(okMsg.success).toBe(true);
  });

  it("strips any attempted role escalation field from profile updates", () => {
    const parsed = updateProfileSchema.parse({
      displayName: "Sneaky Elf",
      role: "admin",
    });
    expect("role" in parsed).toBe(false);
  });
});

function walkFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Static Security & Privacy Boundary Audit", () => {
  it("never references server secrets or service-role clients inside client components", () => {
    const srcRoot = path.resolve(__dirname, "../src");
    const files = walkFiles(srcRoot);
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (content.startsWith('"use client"') || content.startsWith("'use client'")) {
        expect(content).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
        expect(content).not.toContain("SUPABASE_SECRET_KEY");
        expect(content).not.toContain("createServiceRoleClient");
        expect(content).not.toContain("INVITE_CODE_PEPPER");
      }
    }
  });

  it("never queries santa_assignments or private gift notes in admin routes or components", () => {
    const adminPaths = [
      path.resolve(__dirname, "../src/app/admin"),
      path.resolve(__dirname, "../src/components/admin"),
    ];
    for (const dir of adminPaths) {
      for (const file of walkFiles(dir)) {
        const content = fs.readFileSync(file, "utf8");
        expect(content).not.toContain("santa_assignments");
        expect(content).not.toContain("gift_description");
        expect(content).not.toContain("receiver_id");
        expect(content).not.toContain(".from(\"gifts\")");
      }
    }
  });

  it("rejects unauthorized cron reveal invocations", async () => {
    const prevSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-cron-secret-value-at-least-32-chars";
    try {
      const noAuthRes = await cronRevealGet(
        new Request("http://localhost:3000/api/cron/reveal")
      );
      expect(noAuthRes.status).toBe(401);

      const badAuthRes = await cronRevealGet(
        new Request("http://localhost:3000/api/cron/reveal", {
          headers: { Authorization: "Bearer wrong-secret-value" },
        })
      );
      expect(badAuthRes.status).toBe(401);
    } finally {
      if (prevSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevSecret;
    }
  });

  it("prefers non-localhost request or Vercel URL over accidental localhost NEXT_PUBLIC_APP_URL", () => {
    const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    const prevVercelEnv = process.env.VERCEL_ENV;
    const prevVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const prevVercelUrl = process.env.VERCEL_URL;

    try {
      expect(isLocalhostUrl("http://localhost:3000")).toBe(true);
      expect(
        isLocalhostUrl("https://secret-santa-2026-gray-theta.vercel.app")
      ).toBe(false);

      process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
      expect(
        resolveAppUrlFromEnvAndHost({
          forwardedHost: "secret-santa-2026-gray-theta.vercel.app",
          forwardedProto: "https",
        })
      ).toBe("https://secret-santa-2026-gray-theta.vercel.app");

      process.env.VERCEL_ENV = "production";
      process.env.VERCEL_PROJECT_PRODUCTION_URL =
        "secret-santa-2026-gray-theta.vercel.app";
      expect(resolveAppUrlFromEnvAndHost()).toBe(
        "https://secret-santa-2026-gray-theta.vercel.app"
      );

      process.env.NEXT_PUBLIC_APP_URL =
        "https://secret-santa-2026-gray-theta.vercel.app/";
      expect(
        resolveAppUrlFromEnvAndHost({
          host: "localhost:3000",
        })
      ).toBe("https://secret-santa-2026-gray-theta.vercel.app");
    } finally {
      if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
      if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevVercelEnv;
      if (prevVercelProd === undefined) {
        delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      } else {
        process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercelProd;
      }
      if (prevVercelUrl === undefined) delete process.env.VERCEL_URL;
      else process.env.VERCEL_URL = prevVercelUrl;
    }
  });

  it("clamps invite expiry before future event start and falls back to 7 days when start has passed", () => {
    const nowMs = Date.parse("2026-12-02T10:00:00.000Z");

    expect(computeInviteCodeExpiry("2026-12-03T10:00:00.000Z", nowMs)).toBe(
      "2026-12-03T09:59:00.000Z"
    );
    expect(computeInviteCodeExpiry("2026-12-02T10:00:30.000Z", nowMs)).toBe(
      "2026-12-02T10:00:25.000Z"
    );
    expect(computeInviteCodeExpiry("2026-12-21T09:00:00.000Z", nowMs)).toBe(
      "2026-12-09T10:00:00.000Z"
    );
    expect(computeInviteCodeExpiry("2026-12-01T09:00:00.000Z", nowMs)).toBe(
      "2026-12-09T10:00:00.000Z"
    );
  });
});
