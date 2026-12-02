import { z } from "zod";

export const createInvitationSchema = z.object({
  eventId: z.string().uuid("Valid event is required."),
  count: z.coerce
    .number()
    .int()
    .min(1, "Generate at least 1 code.")
    .max(30, "Maximum 30 codes per batch."),
  maxUses: z.coerce
    .number()
    .int()
    .min(1, "Max uses must be at least 1.")
    .max(500, "Maximum 500 uses per code.")
    .default(1),
  expiresAt: z.string().min(1, "Expiration date & time (IST) is required."),
});

export const redeemInvitationSchema = z.object({
  code: z
    .string()
    .trim()
    .min(8, "Invitation code must be at least 8 characters.")
    .max(40, "Invalid invitation code format.")
    .regex(/^[A-Za-z0-9-]+$/, "Code can only contain letters, numbers, and hyphens."),
});
