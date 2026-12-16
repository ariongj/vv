import type { ReactNode } from "react";

/**
 * The opening of a public page: its kicker, the page's only h1, a lead paragraph, the actions and a
 * decorative block of red square, dot grid and stripes. On a phone the decoration shrinks to a strip,
 * so the title, the lead and the actions fit the first screen.
 */
export function PageHero({
  kicker,
  title,
  lead,
  children,
  titleId = "page-title",
}: {
  kicker: string;
  title: ReactNode;
  /** One paragraph of phrasing content: text, links, emphasis. */
  lead?: ReactNode;
  /** The actions: buttons and links, laid out in a row by .vs-actions. */
  children?: ReactNode;
  titleId?: string;
}) {
  return (
    <section className="vs-hero" aria-labelledby={titleId}>
      <div className="vs-inner vs-hero-grid">
        <div className="vs-hero-copy">
          <span className="section-kicker">{kicker}</span>
          <h1 id={titleId}>{title}</h1>
          {lead && <p className="vs-lead">{lead}</p>}
          {children && <div className="vs-actions">{children}</div>}
        </div>
        <div className="vs-hero-art" aria-hidden="true">
          <span className="vs-art-square" />
          <span className="vs-art-dots" />
          <span className="vs-art-stripes" />
        </div>
      </div>
    </section>
  );
}
