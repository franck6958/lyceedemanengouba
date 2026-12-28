import { FINANCE_ROLES, requireFinance } from "@/lib/auth/session";
import { AccountingNav } from "./accounting-nav";

/** Cash box and bank, book, reports. Each page checks its reader again. */
export default async function AccountingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireFinance(...FINANCE_ROLES);
  return (
    <>
      <AccountingNav />
      {children}
    </>
  );
}
