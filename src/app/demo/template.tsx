import { ScreenTransition } from "@/components/ui/ScreenTransition";

export default function DemoTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ScreenTransition>{children}</ScreenTransition>;
}
