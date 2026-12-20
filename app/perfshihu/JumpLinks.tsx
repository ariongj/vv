"use client";

import type { FocusEvent } from "react";

/** A part of the page the links lead to: the id of its section and the link's words. */
export type JumpPart = { id: string; label: string };

/**
 * Brings a link that receives focus fully into view. On a phone the links keep to one row that scrolls
 * sideways, and a browser leaves that row where it is when a link already shows in part, so the last links
 * would take the keyboard focus while hidden. The row's scroll padding keeps the link clear of the edge.
 */
function reveal(event: FocusEvent<HTMLAnchorElement>) {
  event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** The links to the parts of the Përfshihu page, under its hero. */
export function JumpLinks({ parts }: { parts: readonly JumpPart[] }) {
  return (
    <ul>
      {parts.map((part) => (
        <li key={part.id}>
          <a href={`#${part.id}`} onFocus={reveal}>
            {part.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
