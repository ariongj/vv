"use client";

import { useState, type CSSProperties } from "react";
import { followPointer, MAPPED_CENTRES, MapLayers, MIDDLE } from "./CountryMap";

/**
 * The first screen of /qendrat: the country in dots, where every Centre is a link to its row in the list
 * below. The Centre under the pointer or the keyboard focus lights its surroundings.
 */
export function CentreMap({ anchorOf }: { anchorOf: Record<string, string> }) {
  const [lit, setLit] = useState("");
  const centre = MAPPED_CENTRES.find((item) => item.id === lit) ?? null;
  const light = centre ?? MIDDLE;
  return (
    <nav
      className="hm-map"
      aria-label="Qendrat në hartë"
      data-chosen={centre ? "" : undefined}
      style={{ "--x": `${light.x}%`, "--y": `${light.y}%` } as CSSProperties}
      onPointerMove={followPointer}
    >
      <MapLayers />
      {MAPPED_CENTRES.map((item) => (
        <a
          key={item.id}
          href={`#${anchorOf[item.id]}`}
          className="hm-spot"
          data-side={item.side}
          style={{ left: `${item.x}%`, top: `${item.y}%` }}
          onPointerEnter={() => setLit(item.id)}
          onFocus={() => setLit(item.id)}
        >
          <i aria-hidden="true" />
          <span>{item.municipality}</span>
        </a>
      ))}
    </nav>
  );
}
