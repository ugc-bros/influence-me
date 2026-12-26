import { ViewTransition, type ReactNode } from "react";

export function ScreenTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{
        "nav-forward": "screen-forward",
        "nav-back": "screen-back",
        default: "screen-fade",
      }}
      exit={{
        "nav-forward": "screen-forward",
        "nav-back": "screen-back",
        default: "screen-fade",
      }}
      default="none"
    >
      <div className="screen-frame">{children}</div>
    </ViewTransition>
  );
}
