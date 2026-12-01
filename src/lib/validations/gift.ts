import { z } from "zod";

export const updateGiftSchema = z.object({
  eventId: z.string().uuid(),
  status: z.enum(["preparing", "ready", "delivered"]),
  giftTitle: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
  budgetConfirmed: z.boolean().default(true),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  department: z.string().trim().max(80).optional().default(""),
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
