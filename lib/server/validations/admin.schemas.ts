import { z } from "zod";

export const provisionAdminSchema = z.object({
  clerkUserId: z.string().min(1, "clerkUserId is required"),
  email: z.string().email().optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
  status: z.string().optional(),
  action: z.string().optional(),
  verificationStatus: z.string().optional(),
  accountStatus: z.string().optional(),
});

export const categoryCreateSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(["industry", "occupation", "skill"]),
});

export const categoryUpdateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  type: z.enum(["industry", "occupation", "skill"]).optional(),
  active: z.boolean().optional(),
});
export const userListSchema = z.object({
  search: z.string().trim().default(""),
  role: z.union([z.enum(["candidate", "employer", "staff", "admin"]), z.literal("")]).default(""),
  status: z.union([z.enum(["active", "suspended", "deleted"]), z.literal("")]).default(""),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type UserListQuery = z.infer<typeof userListSchema>;