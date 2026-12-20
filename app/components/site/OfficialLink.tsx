import type { ReactNode } from "react";

/** Read after the visible text: where the link leads and that it opens a new tab. */
const OFFICIAL_SITE_NOTE = "në faqen zyrtare të Lëvizjes, hapet në skedë të re";

/**
 * A link that leaves this concept for the movement's own website (or a document it filed). It opens in a
 * new tab, shows ↗ and tells screen readers both. Take the address from lib/official-links.ts.
 * `note` replaces the spoken note when the link leads elsewhere, as the statute PDF at the KQZ does.
 */
export function OfficialLink({
  href,
  children,
  className,
  note = OFFICIAL_SITE_NOTE,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  note?: string;
}) {
  return (
    <a className={className} href={href} target="_blank" rel="noreferrer">
      {children}
      <span className="vs-ext" aria-hidden="true">
        ↗
      </span>
      <span className="sr-only"> ({note})</span>
    </a>
  );
}
