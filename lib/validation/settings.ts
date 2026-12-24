import { z } from "zod";

export const establishmentSchema = z.object({
  name: z.string().min(1),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.union([z.email(), z.literal("")]).optional(),
  bulletinHeader: z.string().max(300).optional(),
  bulletinFooter: z.string().max(300).optional(),
});
export type EstablishmentValues = z.infer<typeof establishmentSchema>;

export const schoolYearSchema = z
  .object({
    label: z.string().trim().min(1).max(40),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
  })
  .refine((data) => data.end_date > data.start_date, {
    message: "La date de fin doit être après la date de début.",
    path: ["end_date"],
  });
export type SchoolYearValues = z.infer<typeof schoolYearSchema>;

export const holidaySchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    name_en: z.string().trim().max(80).optional(),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
  })
  .refine((data) => data.end_date >= data.start_date, { path: ["end_date"] });
export type HolidayValues = z.infer<typeof holidaySchema>;

export const sectionSchema = z.object({
  code: z.enum(["FR", "EN"]),
  name_fr: z.string().min(1),
  name_en: z.string().min(1),
});
export type SectionValues = z.infer<typeof sectionSchema>;
