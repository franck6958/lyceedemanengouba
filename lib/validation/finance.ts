import { z } from "zod";
import { CATEGORIES } from "@/lib/finance/categories";
import { METHODS } from "@/lib/finance/methods";

/** FCFA has no cents; the database keeps amounts in 32 bits. */
const amount = z.number().int().positive().max(100_000_000);
const reason = z.string().trim().min(5).max(500);

export const paymentSchema = z
  .object({
    student_id: z.string().min(1),
    school_year_id: z.string().min(1),
    amount,
    method: z.enum(METHODS),
    reference: z.string().trim().max(100).optional(),
  })
  // Cash leaves no trace elsewhere; the others have a number to find them by.
  .refine((p) => p.method === "cash" || !!p.reference, { path: ["reference"] });
export type PaymentValues = z.infer<typeof paymentSchema>;

/** The form, and what tells two sendings of it from two payments. */
export const paymentRequestSchema = z.object({
  payment: paymentSchema,
  request_key: z.uuid(),
  /** The user knows that the same payment was recorded today already. */
  again: z.boolean(),
});
export type PaymentRequest = z.infer<typeof paymentRequestSchema>;

/** One or the other. */
export const cancellationSchema = z
  .object({
    payment_id: z.string().min(1).optional(),
    expense_id: z.string().min(1).optional(),
    reason,
  })
  .refine((c) => !c.payment_id !== !c.expense_id);
export type CancellationValues = z.infer<typeof cancellationSchema>;

export const decisionSchema = z
  .object({
    request_id: z.string().min(1),
    accept: z.boolean(),
    note: z.string().trim().max(500).optional(),
  })
  // The bursar must know why.
  .refine((d) => d.accept || !!d.note, { path: ["note"] });
export type DecisionValues = z.infer<typeof decisionSchema>;

export const reductionSchema = z.object({
  student_id: z.string().min(1),
  school_year_id: z.string().min(1),
  kind: z.enum(["discount", "exemption"]),
  amount,
  reason,
});
export type ReductionValues = z.infer<typeof reductionSchema>;

export const expenseSchema = z
  .object({
    category: z.enum(CATEGORIES),
    beneficiary: z.string().trim().min(2).max(150),
    reason,
    amount,
    method: z.enum(METHODS),
    reference: z.string().trim().max(100).optional(),
  })
  .refine((e) => e.method === "cash" || !!e.reference, { path: ["reference"] });
export type ExpenseValues = z.infer<typeof expenseSchema>;

export const expenseRequestSchema = z.object({
  expense: expenseSchema,
  request_key: z.uuid(),
  /** The user knows that the same expense was recorded today already. */
  again: z.boolean(),
});
export type ExpenseRequest = z.infer<typeof expenseRequestSchema>;

/** Up to this amount, the bursar validates alone; null: never. */
export const thresholdSchema = z.number().int().min(0).max(100_000_000).nullable();

/** "[date limite]": a gap left in a ready-made text. */
export const NOTICE_GAP = /\[[^\]\n]{1,40}\]/;
export const NOTICES_AT_ONCE = 10;

/** A message to the parents of some pupils. */
export const noticeSchema = z.object({
  /** One per sending, chosen by the browser: a second try writes to nobody
   *  twice. */
  batch: z.uuid(),
  subject: z.string().trim().min(3).max(120).refine((s) => !NOTICE_GAP.test(s)),
  message: z.string().trim().min(10).max(2000).refine((s) => !NOTICE_GAP.test(s)),
  student_ids: z.array(z.string().min(1)).min(1).max(NOTICES_AT_ONCE),
});
export type NoticeValues = z.infer<typeof noticeSchema>;

/** From the cash box to the bank, or back. */
export const transferSchema = z.object({
  kind: z.enum(["deposit", "withdrawal"]),
  amount,
  reason,
  /** Number of the slip or of the cheque. */
  reference: z.string().trim().min(1).max(100),
  request_key: z.uuid(),
});
export type TransferValues = z.infer<typeof transferSchema>;

const balance = z.number().int().min(-1_000_000_000).max(1_000_000_000);

/** What there really is; the balances seen on the screen, so that nothing
 *  recorded in between is undone. */
export const balancesSchema = z.object({
  cash: balance.min(0),
  bank: balance,
  seen_cash: balance,
  seen_bank: balance,
  reason,
  request_key: z.uuid(),
});
export type BalancesValues = z.infer<typeof balancesSchema>;

export const closingSchema = z.object({
  day: z.iso.date(),
  counted: balance.min(0),
  /** What the books said when the cash was counted. */
  expected: balance,
  note: z.string().trim().max(500).optional(),
});
export type ClosingValues = z.infer<typeof closingSchema>;
