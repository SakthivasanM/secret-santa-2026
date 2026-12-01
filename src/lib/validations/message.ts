import { z } from "zod";

export const sendAnonymousMessageSchema = z.object({
  eventId: z.string().uuid(),
  messageType: z.enum(["welcome", "compliment", "clue", "general", "thank_you"]),
  message: z
    .string()
    .trim()
    .min(2, "Message cannot be empty.")
    .max(1000, "Message must be under 1000 characters."),
});
