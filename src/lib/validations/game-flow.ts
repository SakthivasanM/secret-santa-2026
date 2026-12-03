import { z } from "zod";

export const submitSantaGuessSchema = z.object({
  eventId: z.string().uuid("Invalid event identifier."),
  guessedSantaId: z
    .string()
    .uuid("Please select who you think your Secret Santa is."),
  guessMessage: z
    .string()
    .trim()
    .max(1000, "Message or explanation must be under 1000 characters.")
    .optional()
    .default(""),
});

export const createSantaDareSchema = z.object({
  eventId: z.string().uuid("Invalid event identifier."),
  dareTitle: z
    .string()
    .trim()
    .min(3, "Add a short dare title (at least 3 characters).")
    .max(120, "Dare title must be under 120 characters."),
  dareText: z
    .string()
    .trim()
    .min(3, "Write dare instructions (at least 3 characters) for your Receiver.")
    .max(600, "Dare description must be under 600 characters."),
});

export const requestDifferentDareSchema = z.object({
  eventId: z.string().uuid("Invalid event identifier."),
  reason: z
    .string()
    .trim()
    .min(3, "Please explain briefly why you need a different dare.")
    .max(400, "Reason must be under 400 characters."),
});

export const submitDareProofSchema = z.object({
  eventId: z.string().uuid("Invalid event identifier."),
  proofText: z
    .string()
    .trim()
    .min(3, "Describe how you completed the dare (at least 3 characters).")
    .max(1000, "Proof note must be under 1000 characters."),
  proofUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || /^https?:\/\/.+/.test(v),
      "Optional proof link must start with http:// or https://."
    )
    .optional()
    .default(""),
});

export const adminReviewDareSchema = z.object({
  eventId: z.string().uuid("Invalid event identifier."),
  recipientId: z.string().uuid("Invalid participant identifier."),
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z
    .string()
    .trim()
    .max(500, "Review note must be under 500 characters.")
    .optional()
    .default(""),
});

export const markGiftReceivedSchema = z.object({
  eventId: z.string().uuid("Invalid event identifier."),
  giftReceivedNote: z
    .string()
    .trim()
    .max(500, "Thank-you or gift note must be under 500 characters.")
    .optional()
    .default(""),
});

export const adminSendNotificationSchema = z.object({
  eventId: z.string().uuid("Invalid event identifier."),
  title: z.string().trim().min(2, "Title is required.").max(120),
  message: z.string().trim().min(2, "Message is required.").max(1000),
  actionUrl: z.string().trim().max(200).optional().default("/notifications"),
  recipientIds: z.array(z.string().uuid()).optional(),
});
