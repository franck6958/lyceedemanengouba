import { z } from "zod";

export const createThreadSchema = z.object({
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(5000),
  recipient_ids: z.array(z.string().min(1)).min(1).max(50),
});
export type CreateThreadValues = z.infer<typeof createThreadSchema>;

export const postMessageSchema = z.object({
  thread_id: z.string().min(1),
  body: z.string().min(1).max(5000),
});
export type PostMessageValues = z.infer<typeof postMessageSchema>;
