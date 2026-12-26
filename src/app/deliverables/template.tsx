import { ScreenTransition } from "@/components/ui/ScreenTransition";

export default function DeliverablesTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ScreenTransition>{children}</ScreenTransition>;
}
