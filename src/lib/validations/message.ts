import { z } from "zod";

export const sendAnonymousMessageSchema = z.object({
  eventId: z.string().uuid(),
  recipientRole: z.enum(["receiver", "santa"]).default("receiver"),
  message: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(1000, "Message must be under 1000 characters."),
});
