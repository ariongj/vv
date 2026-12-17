import type { ReactNode } from "react";
import { Art, type ArtName } from "../Art";

/**
 * The opening of a public page: its kicker, the page's only h1, a lead paragraph, the actions and, beside
 * them, the page's illustration in a framed block (or, without one, a decorative block of red square, dot
 * grid and stripes). On a phone the illustration becomes a short banner above the copy, so the title, the
 * lead and the first action still fit the first screen.
 */
export function PageHero({
  kicker,
  title,
  lead,
  children,
  titleId = "page-title",
  art,
}: {
  kicker: string;
  title: ReactNode;
  /** One paragraph of phrasing content: text, links, emphasis. */
  lead?: ReactNode;
  /** The actions: buttons and links, laid out in a row by .vs-actions. */
  children?: ReactNode;
  titleId?: string;
  /** The page's illustration. It is the first picture of the page, so it is fetched at once. */
  art?: ArtName;
}) {
  return (
    <section className={art ? "vs-hero vs-hero-pictured" : "vs-hero"} aria-labelledby={titleId}>
      <div className="vs-inner vs-hero-grid">
        <div className="vs-hero-copy">
          <span className="section-kicker">{kicker}</span>
          <h1 id={titleId}>{title}</h1>
          {lead && <p className="vs-lead">{lead}</p>}
          {children && <div className="vs-actions">{children}</div>}
        </div>
        {art ? (
          <div className="vs-frame vs-hero-picture">
            <Art
              name={art}
              eager
              sizes="(max-width: 760px) calc(100vw - 40px), (max-width: 1200px) 46vw, 560px"
            />
          </div>
        ) : (
          <div className="vs-hero-art" aria-hidden="true">
            <span className="vs-art-square" />
            <span className="vs-art-dots" />
            <span className="vs-art-stripes" />
          </div>
        )}
      </div>
    </section>
  );
}
