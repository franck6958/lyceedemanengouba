/** Means of payment, as the database names them. Shared with the screens. */
export const METHODS = ["cash", "mobile_money", "bank", "cheque"] as const;
export type Method = (typeof METHODS)[number];

export const isMethod = (value: string): value is Method =>
  (METHODS as readonly string[]).includes(value);
