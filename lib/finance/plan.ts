export type InstallmentRow = {
  id: string;
  label: string;
  amount: number;
  /** What is left once earlier installments are covered. */
  remaining: number;
  dueDate: Date;
  covered: boolean;
  overdue: boolean;
};

/**
 * A student's installments, in order, each covered by what is left of the
 * payments after the earlier ones. A discount shortens the plan from its end:
 * the last installments shrink, the dates of the others stay.
 */
export function planRows(
  installments: { id: string; label: string; amount: number; dueDate: Date }[],
  paid: number,
  reductions: number,
  today: Date
) {
  const owed = Math.max(
    0,
    installments.reduce((sum, i) => sum + i.amount, 0) - reductions
  );
  let before = 0;
  let overdueAmount = 0;
  const rows = installments.map((inst): InstallmentRow => {
    const after = Math.min(owed, before + inst.amount);
    const remaining = Math.max(0, after - Math.max(before, paid));
    before = after;
    const overdue = remaining > 0 && inst.dueDate < today;
    if (overdue) overdueAmount += remaining;
    return { ...inst, remaining, covered: remaining === 0, overdue };
  });
  return { rows, overdueAmount };
}
