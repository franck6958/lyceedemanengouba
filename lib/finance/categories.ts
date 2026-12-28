/** What an expense is for, as the database names it. Shared with the screens. */
export const CATEGORIES = [
  "supplies",
  "equipment",
  "maintenance",
  "utilities",
  "staff",
  "transport",
  "exams",
  "activities",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const isCategory = (value: string): value is Category =>
  (CATEGORIES as readonly string[]).includes(value);

export const EXPENSE_STATUSES = ["pending", "validated", "refused"] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];
export const isExpenseStatus = (value: string): value is ExpenseStatus =>
  (EXPENSE_STATUSES as readonly string[]).includes(value);
