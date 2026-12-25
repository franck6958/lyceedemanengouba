/** Lateness counted per term. */
export function LateTerms({
  terms,
}: {
  terms: { id: string; name: string; count: number }[];
}) {
  return (
    <ul className="flex flex-col divide-y">
      {terms.map((term) => (
        <li
          key={term.id}
          className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
        >
          <span className="min-w-0 text-sm font-semibold">{term.name}</span>
          <span className="text-lg font-bold tracking-tight tabular-nums">
            {term.count}
          </span>
        </li>
      ))}
    </ul>
  );
}
