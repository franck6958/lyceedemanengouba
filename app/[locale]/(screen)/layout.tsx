import { ConfirmProvider } from "@/components/ui/confirm-dialog";

/** Class council and gate: they take the whole screen, without the menu. */
export default function ScreenLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ConfirmProvider>{children}</ConfirmProvider>;
}
