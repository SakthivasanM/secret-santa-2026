import { z } from "zod";

export const createInvitationSchema = z.object({
  eventId: z.string().uuid("Valid event is required."),
  label: z.string().trim().min(2, "Label is required.").max(80),
  maxUses: z.coerce
    .number()
    .int()
    .min(1, "Minimum 1 use.")
    .max(500, "Maximum 500 uses."),
  expiresAt: z.string().optional().nullable(),
});

export const redeemInvitationSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, "Invitation code must be at least 6 characters.")
    .max(64, "Invalid invitation code format.")
    .regex(/^[A-Za-z0-9-]+$/, "Code can only contain letters, numbers, and hyphens."),
});
