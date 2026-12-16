import type { ReactNode } from "react";

/**
 * The head of a section: a red bar, the kicker, the h2 that names the section and an intro paragraph.
 * `id` is the id of the h2; the section points at it with aria-labelledby.
 */
export function SectionHead({
  id,
  kicker,
  title,
  children,
}: {
  id: string;
  kicker?: string;
  title: ReactNode;
  /** The intro: one paragraph of phrasing content. */
  children?: ReactNode;
}) {
  return (
    <div className="vs-head">
      {kicker && <span className="section-kicker">{kicker}</span>}
      <h2 id={id}>{title}</h2>
      {children && <p className="vs-intro">{children}</p>}
    </div>
  );
}
