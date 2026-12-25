import { z } from "zod";

export const announcementSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  section_id: z.string().optional(),
  class_id: z.string().optional(),
  role: z
    .enum([
      "super_admin",
      "direction",
      "censeur",
      "secretariat",
      "enseignant",
      "eleve",
      "parent",
    ])
    .optional(),
});
/** Who it is for cannot change: those already told would not know. */
export const announcementEditSchema = z.object({
  title: z.string().trim().min(1),
  body: z.string().trim().min(1),
  /** Tells the readers again. */
  notify: z.boolean(),
});
export type AnnouncementEditValues = z.infer<typeof announcementEditSchema>;

export type AnnouncementValues = z.infer<typeof announcementSchema>;
