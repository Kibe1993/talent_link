import { z } from "zod";

export const sendMessageSchema = z.object({
  candidateId: z.string().uuid(),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(5000),
});