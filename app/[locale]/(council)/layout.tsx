import { ConfirmProvider } from "@/components/ui/confirm-dialog";

/** The class council takes the whole screen: no menu, no header. */
export default function CouncilLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ConfirmProvider>{children}</ConfirmProvider>;
}
