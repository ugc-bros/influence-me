import { ScreenTransition } from "@/components/ui";

export default function CreatorTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ScreenTransition>{children}</ScreenTransition>;
}
