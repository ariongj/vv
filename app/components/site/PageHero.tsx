import type { ReactNode } from "react";
import { Art, type ArtName } from "../Art";

/**
 * The first screen of a public page: the page's only h1, a lead, the actions and the page's picture, which
 * runs off the right edge and fades into the dark ground under the words. `figure` takes the picture's place
 * with something to use, such as the map of the Centres. On a phone the picture stands above the words.
 */
export function PageHero({
  kicker,
  title,
  lead,
  children,
  titleId = "page-title",
  art,
  figure,
}: {
  /** A label the page must carry in its first screen, such as "LISTË PROVUESE". */
  kicker?: string;
  title: ReactNode;
  /** One paragraph of phrasing content: text, links, emphasis. */
  lead?: ReactNode;
  /** The actions: buttons and links, laid out in a row by .vs-actions. */
  children?: ReactNode;
  titleId?: string;
  /** The page's illustration. It is the first picture of the page, so it is fetched at once. */
  art?: ArtName;
  figure?: ReactNode;
}) {
  const kind = figure ? "vs-hero vs-hero-figured" : art ? "vs-hero vs-hero-pictured" : "vs-hero";
  return (
    <section className={kind} aria-labelledby={titleId}>
      {art && !figure && (
        <div className="vs-hero-picture">
          <Art name={art} eager sizes="(max-width: 860px) 100vw, 64vw" />
        </div>
      )}
      <div className="vs-inner vs-hero-grid">
        <div className="vs-hero-copy">
          {kicker && <p className="section-kicker">{kicker}</p>}
          <h1 id={titleId}>{title}</h1>
          {lead && <p className="vs-lead">{lead}</p>}
          {children && <div className="vs-actions">{children}</div>}
        </div>
        {figure}
      </div>
    </section>
  );
}
