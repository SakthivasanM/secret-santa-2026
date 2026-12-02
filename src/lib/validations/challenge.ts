import { z } from "zod";

export const challengeFormSchema = z.object({
  eventId: z.string().uuid(),
  dayNumber: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(5).max(800),
  points: z.coerce.number().int().min(5).max(500),
  isActive: z.boolean().default(true),
});

export const submitChallengeSchema = z.object({
  challengeId: z.string().uuid(),
  eventId: z.string().uuid(),
  submissionText: z
    .string()
    .trim()
    .min(5, "Please share a meaningful response (at least 5 characters).")
    .max(1000, "Response must be under 1000 characters."),
  submissionUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || /^https?:\/\/.+/.test(v),
      "Optional link must start with http:// or https://."
    )
    .optional()
    .default(""),
});
