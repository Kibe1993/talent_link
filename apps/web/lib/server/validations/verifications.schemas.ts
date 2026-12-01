import { z } from "zod";

export const decideVerificationSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().optional(),
}).refine(
  (data) => data.decision !== "rejected" || (data.reason !== undefined && data.reason.length > 0),
  { message: "A reason is required when rejecting a verification" },
);

export const eventsSearchSchema = z.object({
  query: z.string().min(1).max(200),
  filters: z.record(z.string(), z.string()).optional(),
  resultCount: z.number().int().min(0).optional(),
});

export const profileViewSchema = z.object({
  candidateId: z.string().uuid(),
});