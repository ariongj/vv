import type { ComponentProps } from "react";

type SafeLinkProps = ComponentProps<"a">;

export function SafeLink({ children, ...props }: SafeLinkProps) {
  // Document navigation keeps authentication and history authoritative on both
  // runtimes. The current framework's hydrated Link throws before navigating.
  return <a {...props}>{children}</a>;
}
