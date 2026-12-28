/** Means of payment, as the database names them. Shared with the screens. */
export const METHODS = ["cash", "mobile_money", "bank", "cheque"] as const;
export type Method = (typeof METHODS)[number];

/** Where the money is: in the cash box, or anywhere else. */
export const accountOf = (method: string): "cash" | "bank" =>
  method === "cash" ? "cash" : "bank";

export const isMethod = (value: string): value is Method =>
  (METHODS as readonly string[]).includes(value);
