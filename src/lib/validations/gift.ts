import { z } from "zod";

export const updateGiftSchema = z.object({
  eventId: z.string().uuid(),
  giftStatus: z.enum(["planning", "purchased", "wrapped", "delivered"]),
  giftDescription: z.string().trim().max(500).optional().default(""),
  budgetConfirmed: z.boolean().refine((val) => val === true, {
    message: "Please confirm your gift stays within the team budget range.",
  }),
});

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(80),
  department: z.string().trim().max(80).optional().default(""),
  designation: z.string().trim().max(80).optional().default(""),
  wishlist: z.string().trim().max(600).optional().default(""),
  giftPreferences: z.string().trim().max(600).optional().default(""),
  avatarUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || /^https?:\/\/.+/.test(v),
      "Avatar URL must start with http:// or https://."
    )
    .optional()
    .default(""),
});

export const adminUpdateParticipantProfileSchema = z.object({
  eventId: z.string().uuid(),
  userId: z.string().uuid(),
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(80),
  department: z.string().trim().max(80).optional().default(""),
  designation: z.string().trim().max(80).optional().default(""),
});
