import { z } from "zod";

export const createEventSchema = z
  .object({
    name: z.string().trim().min(3, "Event name is required.").max(120),
    description: z.string().trim().max(500).optional().default(""),
    minBudgetInr: z.coerce.number().int().min(50).max(50000),
    maxBudgetInr: z.coerce.number().int().min(100).max(100000),
    registrationStartAt: z.string().optional().default(""),
    registrationEndAt: z.string().optional().default(""),
    startAt: z.string().min(1, "Start date & time is required."),
    revealAt: z.string().min(1, "Reveal date & time is required."),
  })
  .refine((v) => v.maxBudgetInr >= v.minBudgetInr, {
    message: "Max budget must be greater than or equal to min budget.",
    path: ["maxBudgetInr"],
  });

export const updateEventDetailsSchema = z
  .object({
    eventId: z.string().uuid(),
    name: z.string().trim().min(3, "Event name is required.").max(120),
    description: z.string().trim().max(500).optional().default(""),
    minBudgetInr: z.coerce.number().int().min(50).max(50000),
    maxBudgetInr: z.coerce.number().int().min(100).max(100000),
    registrationStartAt: z.string().optional().default(""),
    registrationEndAt: z.string().optional().default(""),
    startAt: z.string().min(1, "Start date & time is required."),
    revealAt: z.string().min(1, "Reveal date & time is required."),
    registrationOpen: z.boolean(),
  })
  .refine((v) => v.maxBudgetInr >= v.minBudgetInr, {
    message: "Max budget must be greater than or equal to min budget.",
    path: ["maxBudgetInr"],
  });

export const updateRevealSettingsSchema = z.object({
  eventId: z.string().uuid(),
  startAt: z.string().min(1, "Start date & time is required."),
  revealAt: z.string().min(1, "Reveal date & time is required."),
  registrationOpen: z.boolean(),
  eventStatus: z.enum([
    "registration",
    "allocation",
    "active",
    "revealed",
    "completed",
    "cancelled",
  ]),
});
