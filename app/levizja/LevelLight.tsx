"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { followPointer, MapLayers } from "../components/site/CountryMap";
import { CENTRE_SPOTS } from "../components/site/kosovo-map";

export type LevelScale = "point" | "center" | "national";

/** The light starts from one place, a dot of Prishtinë, and grows from there. */
const START = CENTRE_SPOTS["Prishtinë"];

/**
 * The levels of the organisation beside one map that stays in view: the light on it covers a neighbourhood
 * while the Pika is read, then the municipality of a Qendra, then the whole country. The levels are the
 * children, each marked with data-scale. Without JavaScript the whole country is lit.
 */
export function LevelLight({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<LevelScale>("national");

  useEffect(() => {
    const levels = [...(root.current?.querySelectorAll<HTMLElement>("li[data-scale]") ?? [])];
    if (!levels.length) return;
    // The level that crosses a line a little under the middle of the screen is the one being read; before
    // the first of them the light waits on the neighbourhood.
    const observer = new IntersectionObserver(
      (entries) => {
        const read = entries.find((entry) => entry.isIntersecting);
        if (read) setScale((read.target as HTMLElement).dataset.scale as LevelScale);
        else if (levels[0].getBoundingClientRect().top > window.innerHeight * 0.6) setScale("point");
      },
      { rootMargin: "-60% 0px -40% 0px" },
    );
    for (const level of levels) observer.observe(level);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="vs-levizja-story" ref={root}>
      <div className="vs-levizja-stage" aria-hidden="true">
        <div
          className="hm-map vs-levizja-map"
          data-chosen=""
          data-reach={scale}
          style={{ "--x": `${START.x}%`, "--y": `${START.y}%` } as CSSProperties}
          onPointerMove={followPointer}
        >
          <MapLayers wave={scale} />
        </div>
      </div>
      {children}
    </div>
  );
}
