import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { FinanceNav } from "./finance-nav";

/** The pages of the bursar's space. Each one checks its reader again. */
export default async function FinanceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { establishmentId } = await requireFinance(...FINANCE_ROLES);
  const waiting = await prisma.cancellationRequest.count({
    where: { establishmentId, status: "pending" },
  });
  return (
    <div className="flex flex-col gap-6">
      <FinanceNav waiting={waiting} />
      {children}
    </div>
  );
}
