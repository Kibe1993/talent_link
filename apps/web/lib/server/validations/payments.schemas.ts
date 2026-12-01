import { z } from "zod";

export const refundSchema = z.object({
  reason: z.string().min(1, "A reason is required for refunds"),
});