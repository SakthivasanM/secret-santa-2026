import { z } from "zod";

export const createEventSchema = z
  .object({
    title: z.string().trim().min(3, "Event title is required.").max(120),
    description: z.string().trim().max(500).optional().default(""),
    minBudgetInr: z.coerce.number().int().min(50).max(50000),
    maxBudgetInr: z.coerce.number().int().min(100).max(100000),
    startDate: z.string().min(1, "Start date is required."),
    endDate: z.string().min(1, "End date is required."),
    revealAt: z.string().min(1, "Reveal date and time is required."),
  })
  .refine((v) => v.maxBudgetInr >= v.minBudgetInr, {
    message: "Max budget must be greater than or equal to min budget.",
    path: ["maxBudgetInr"],
  });

export const updateRevealSettingsSchema = z.object({
  eventId: z.string().uuid(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  revealAt: z.string().min(1),
  status: z.enum([
    "draft",
    "registration_open",
    "locked",
    "active",
    "completed",
  ]),
});
