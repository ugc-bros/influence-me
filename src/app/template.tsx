import { ScreenTransition } from "@/components/ui/ScreenTransition";

export default function RootTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ScreenTransition>{children}</ScreenTransition>;
}
