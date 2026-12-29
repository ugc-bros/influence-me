import { ScreenTransition } from "@/components/ui";

export default function CreatorsTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ScreenTransition>{children}</ScreenTransition>;
}
