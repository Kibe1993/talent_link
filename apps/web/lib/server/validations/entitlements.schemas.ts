import { z } from "zod";

const uuidSchema = z.string().uuid();

export const unlockSchema = z.object({
  candidateId: uuidSchema,
});