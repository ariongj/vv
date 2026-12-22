import type { ReactNode } from "react";

/**
 * The head of a section: a large h2 that names it and, beside or under it, one short paragraph.
 * `id` is the id of the h2; the section points at it with aria-labelledby.
 */
export function SectionHead({
  id,
  title,
  children,
}: {
  id: string;
  title: ReactNode;
  /** The intro: one paragraph of phrasing content. */
  children?: ReactNode;
}) {
  return (
    <div className="vs-head">
      <h2 id={id}>{title}</h2>
      {children && <p className="vs-intro">{children}</p>}
    </div>
  );
}
