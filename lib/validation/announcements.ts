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
export type AnnouncementValues = z.infer<typeof announcementSchema>;
