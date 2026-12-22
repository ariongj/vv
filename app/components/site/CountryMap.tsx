import type { PointerEvent } from "react";
import { DEMO_CENTERS } from "@/lib/organization";
import { CENTRE_SPOTS, KOSOVO_DOTS, KOSOVO_VIEW } from "./kosovo-map";

/** The Centres of the test list that have a place on the map, each with the names of its Pikë. */
export const MAPPED_CENTRES = DEMO_CENTERS.flatMap((centre) => {
  const spot = CENTRE_SPOTS[centre.municipality];
  return spot
    ? [
        {
          id: centre.id,
          municipality: centre.municipality,
          points: centre.points.map((point) => point.name.replace(/^Pika\s+/u, "")).join(", "),
          ...spot,
        },
      ]
    : [];
});

/** Where the light rests when no Centre is chosen: the middle of the country. */
export const MIDDLE = { x: 52, y: 46 };

/** One more drawing of the dots, seen only through the light its parent's mask lets in. */
function Dots() {
  return (
    <svg viewBox={KOSOVO_VIEW} aria-hidden="true" focusable="false">
      <use href="#kosovo-dots" />
    </svg>
  );
}

/**
 * The country in dots, in layers: the land, the brighter dots under a mouse, the red light round the chosen
 * place (--x and --y of the parent, .hm-map) and one wave of light. A new `wave` draws the wave again. A page
 * holds one map, so the dots are drawn once and used by the other layers.
 */
export function MapLayers({ wave }: { wave?: string }) {
  return (
    <>
      <svg className="hm-map-land" viewBox={KOSOVO_VIEW} aria-hidden="true" focusable="false">
        <path id="kosovo-dots" d={KOSOVO_DOTS} />
      </svg>
      <span className="hm-map-near">
        <Dots />
      </span>
      <span className="hm-map-glow">
        <Dots />
      </span>
      <span className="hm-map-wave" key={wave}>
        <Dots />
      </span>
    </>
  );
}

/** Under a mouse the dots nearest to it brighten; the place goes straight to the style, without a render. */
export function followPointer(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const map = event.currentTarget;
  const box = map.getBoundingClientRect();
  map.style.setProperty("--near-x", `${((event.clientX - box.left) / box.width) * 100}%`);
  map.style.setProperty("--near-y", `${((event.clientY - box.top) / box.height) * 100}%`);
}
