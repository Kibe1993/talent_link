import { z } from "zod";

export const packageCreateSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  priceCents: z.number().int().positive(),
  currency: z.string().default("KES"),
  accessDurationDays: z.number().int().positive(),
  contactUnlockLimit: z.number().int().min(-1).default(-1),
  permittedFeatures: z.array(z.string()).default([]),
  packageType: z.enum(["employer-access", "candidate-screening"]).default("employer-access"),
  active: z.boolean().default(true),
});

export const packageUpdateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  priceCents: z.number().int().positive().optional(),
  currency: z.string().optional(),
  accessDurationDays: z.number().int().positive().optional(),
  contactUnlockLimit: z.number().int().min(-1).optional(),
  permittedFeatures: z.array(z.string()).optional(),
  packageType: z.enum(["employer-access", "candidate-screening"]).optional(),
  active: z.boolean().optional(),
});