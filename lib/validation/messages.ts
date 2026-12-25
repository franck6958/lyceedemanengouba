import { z } from "zod";
import { MAX_ATTACHMENTS } from "@/lib/attachments";

export const createThreadSchema = z.object({
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(5000),
  recipient_ids: z.array(z.string().min(1)).min(1).max(50),
});
export type CreateThreadValues = z.infer<typeof createThreadSchema>;

export const postMessageSchema = z
  .object({
    /** Chosen by the browser: sending again after a cut never duplicates. */
    id: z.uuid(),
    thread_id: z.string().min(1),
    body: z.string().trim().max(5000),
    attachment_ids: z.array(z.string().min(1)).max(MAX_ATTACHMENTS),
  })
  .refine((m) => m.body !== "" || m.attachment_ids.length > 0);
export type PostMessageValues = z.infer<typeof postMessageSchema>;
