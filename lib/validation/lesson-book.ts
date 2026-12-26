import { z } from "zod";
import { LESSON_KINDS, STEP_KINDS } from "@/lib/lesson-book/rules";
import { passwordSchema } from "@/lib/validation/auth";

const text = (max: number) => z.string().trim().max(max);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const optionalDate = z.union([z.iso.date(), z.literal("")]);
const count = z.number().int().min(0).max(500).nullable();

/** Content of a session, as the form and the devices hold it. */
export const sessionValuesSchema = z
  .object({
    classId: z.string().min(1).max(40),
    subjectId: z.string().min(1).max(40),
    date: z.iso.date(),
    startTime: time,
    endTime: time,
    enrolledCount: count,
    absentCount: count,
    sequenceId: z.string().max(40).nullable(),
    syllabusLessonId: z.string().max(40).nullable(),
    kind: z.enum(LESSON_KINDS as [string, ...string[]]),
    completed: z.boolean(),
    context: text(1000),
    expectedAction: text(1000),
    resources: text(1000),
    lesson: text(2000),
    steps: z.partialRecord(z.enum(STEP_KINDS), text(3000)),
    materials: text(500),
    homework: text(1000),
    dueDate: optionalDate,
    observations: text(2000),
    remediation: text(1000),
  })
  .refine((v) => v.endTime > v.startTime, { path: ["endTime"] })
  .refine((v) => !v.homework || (!!v.dueDate && v.dueDate >= v.date), {
    path: ["dueDate"],
  })
  .refine((v) => (v.absentCount ?? 0) <= (v.enrolledCount ?? 500), {
    path: ["absentCount"],
  });
type Parsed = z.infer<typeof sessionValuesSchema>;
export type SessionValues = Omit<Parsed, "kind"> & {
  kind: import("@/lib/generated/prisma/client").LessonKind;
};

export const sessionPayloadSchema = z.object({
  /** Null until the server knows it; clientId then stands for it. */
  id: z.string().max(40).nullable(),
  clientId: z.uuid(),
  /** Changes each time the user saves; the same one sent again does nothing. */
  mutationId: z.uuid(),
  /** Version the changes were made on; 0 for a new session. */
  baseVersion: z.number().int().min(0),
  action: z.enum(["draft", "sign"]),
  /** Set when it was saved without network. */
  deviceAt: z.iso.datetime().nullable(),
  /** The user chose this content over the server's. */
  overwrite: z.boolean().optional(),
  values: sessionValuesSchema,
});
export type SessionPayload = Omit<
  z.infer<typeof sessionPayloadSchema>,
  "values"
> & { values: SessionValues };

export const reasonSchema = text(500).min(3);
export const remarkSchema = text(1000);

export const settingsSchema = z.object({
  trackedFrom: z.iso.date(),
  signatureDelayHours: z.number().int().min(0).max(720),
  lateLessonThreshold: z.number().int().min(1).max(50),
  periodMinutes: z.number().int().min(30).max(120).nullable(),
});
export type SettingsValues = z.infer<typeof settingsSchema>;

export const sequenceDatesSchema = z
  .object({
    sequenceId: z.string().min(1),
    startsOn: optionalDate,
    endsOn: optionalDate,
  })
  .refine((v) => !!v.startsOn === !!v.endsOn && v.startsOn <= v.endsOn);

export const inspectorSchema = z
  .object({
    name: text(100).min(2),
    email: z.email().transform((e) => e.toLowerCase()),
    password: passwordSchema,
    startsOn: z.iso.date(),
    /** Empty: no last day. */
    endsOn: optionalDate,
  })
  .refine((v) => !v.endsOn || v.startsOn <= v.endsOn, { path: ["endsOn"] });
export type InspectorValues = z.infer<typeof inspectorSchema>;

const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.coerce.number().int().min(min).max(max).nullable()
  );

/** One line of a syllabus file. Empty cells are left empty, never guessed. */
export const syllabusRowSchema = z.object({
  module: z.coerce.number().int().min(1).max(99),
  moduleTitle: text(300).min(1),
  situationFamily: text(300),
  number: z.coerce.number().int().min(1).max(999),
  title: text(300).min(1),
  isPractical: z.boolean(),
  plannedHours: z.preprocess(
    (v) =>
      typeof v === "string"
        ? v.trim() === ""
          ? null
          : v.replace(",", ".")
        : v,
    z.coerce.number().min(0).max(200).nullable()
  ),
  sequenceRank: optionalInt(1, 20),
  plannedOn: optionalDate,
  context: text(1000),
  expectedAction: text(1000),
  resources: text(1000),
});
export type SyllabusRow = z.infer<typeof syllabusRowSchema>;

export const syllabusImportSchema = z.object({
  subjectId: z.string().min(1),
  level: text(60).min(1),
  entry: z.enum(["life", "work"]),
  source: text(300),
  rows: z.array(syllabusRowSchema).min(1).max(500),
});
export type SyllabusImport = z.infer<typeof syllabusImportSchema>;
