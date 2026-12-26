import { ArrowRight } from "lucide-react";
import {
  Badge,
  ButtonAccentIcon,
  OnsetButtonLink,
  Surface,
} from "@/components/ui";

export default function GlobalNotFound() {
  return (
    <div className="min-h-[64vh] grid place-items-center px-5 py-16">
      <div className="w-[min(100%,480px)]">
        <Surface padding="lg">
          <div className="flex flex-col items-center text-center gap-4">
            <Badge tone="accent">404</Badge>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">
                Page not found
              </h1>
              <p className="text-sm text-ink-muted">
                The page you requested does not exist or may have moved.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <OnsetButtonLink
                href="/"
                variant="primary"
                size="md"
                transitionTypes={["nav-back"]}
              >
                <span>Back to home</span>
                <ButtonAccentIcon>
                  <ArrowRight size={16} />
                </ButtonAccentIcon>
              </OnsetButtonLink>
              <OnsetButtonLink
                href="/demo/brand"
                variant="secondary"
                size="md"
                transitionTypes={["nav-forward"]}
              >
                Try interactive demo
              </OnsetButtonLink>
            </div>
          </div>
        </Surface>
      </div>
    </div>
  );
}
