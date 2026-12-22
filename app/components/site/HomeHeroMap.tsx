"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { SafeLink as Link } from "../SafeLink";
import type { AccountNextStep } from "../SiteChrome";
import { DEMO_CENTERS } from "@/lib/organization";
import { chooseMunicipality } from "./chooseMunicipality";
import { CENTRE_SPOTS, KOSOVO_DOTS, KOSOVO_VIEW } from "./kosovo-map";

const centres = DEMO_CENTERS.flatMap((centre) => {
  const spot = CENTRE_SPOTS[centre.municipality];
  return spot
    ? [
        {
          municipality: centre.municipality,
          points: centre.points.map((point) => point.name.replace(/^Pika\s+/u, "")).join(", "),
          ...spot,
        },
      ]
    : [];
});

/** Where the light starts when nobody has chosen yet: the middle of the country. */
const MIDDLE = { x: 52, y: 46 };

/** One more drawing of the dots, seen only through the light its parent's mask lets in. */
function Dots() {
  return (
    <svg viewBox={KOSOVO_VIEW} aria-hidden="true" focusable="false">
      <use href="#kosovo-dots" />
    </svg>
  );
}

/**
 * The first screen's map: the country in dots with the Centres of the test list lit on it. A chosen Centre
 * lights its surroundings, says its name and its Pikë beside the map, and becomes the one the application
 * starts with. Every Centre is a button of a search form, so without JavaScript a press loads the page at
 * the list of Centres, already filtered.
 */
export function HomeHeroMap({
  signedIn = false,
  next = null,
}: {
  signedIn?: boolean;
  /** The signed-in person's way forward; it takes the place of a new application. */
  next?: AccountNextStep | null;
}) {
  const [chosen, setChosen] = useState("");
  const map = useRef<HTMLFormElement>(null);
  const centre = centres.find((item) => item.municipality === chosen) ?? null;
  const light = centre ?? MIDDLE;

  function choose(municipality: string) {
    const value = chosen === municipality ? "" : municipality;
    setChosen(value);
    chooseMunicipality(value);
  }

  // Under a mouse the dots nearest to it brighten; the place goes straight to the style, without a render.
  function follow(event: PointerEvent<HTMLFormElement>) {
    if (event.pointerType !== "mouse" || !map.current) return;
    const box = map.current.getBoundingClientRect();
    map.current.style.setProperty("--near-x", `${((event.clientX - box.left) / box.width) * 100}%`);
    map.current.style.setProperty("--near-y", `${((event.clientY - box.top) / box.height) * 100}%`);
  }

  return (
    <>
      <form
        ref={map}
        className="hm-map"
        action="/#kerko-qendren"
        aria-label="Zgjidh Qendrën në hartë"
        data-chosen={centre ? "" : undefined}
        style={{ "--x": `${light.x}%`, "--y": `${light.y}%` } as CSSProperties}
        onPointerMove={follow}
      >
        <svg className="hm-map-land" viewBox={KOSOVO_VIEW} aria-hidden="true" focusable="false">
          <path id="kosovo-dots" d={KOSOVO_DOTS} />
        </svg>
        <span className="hm-map-near">
          <Dots />
        </span>
        <span className="hm-map-glow">
          <Dots />
        </span>
        {/* A new key draws the wave again, out from the Centre just chosen. */}
        <span className="hm-map-wave" key={chosen}>
          <Dots />
        </span>
        {centres.map((item) => (
          <button
            key={item.municipality}
            type="submit"
            name="q"
            value={item.municipality}
            className="hm-spot"
            data-side={item.side}
            aria-pressed={item.municipality === chosen}
            style={{ left: `${item.x}%`, top: `${item.y}%` }}
            onClick={(event) => {
              event.preventDefault();
              choose(item.municipality);
            }}
          >
            <i aria-hidden="true" />
            <span>{item.municipality}</span>
          </button>
        ))}
      </form>
      <div className="hm-choice">
        <div className="hm-choice-text" role="status">
          {centre ? (
            <p key={centre.municipality}>
              <strong>Qendra {centre.municipality}</strong>
              <span>Pikat e testimit: {centre.points}</span>
            </p>
          ) : (
            <p>
              <strong>Prek komunën tënde.</strong>
              <span>Aplikimi shkon te Qendra e saj.</span>
            </p>
          )}
        </div>
        <div className="hm-choice-actions">
          {next ? (
            <Link className="button" href={next.href}>
              {next.label} <span aria-hidden="true">→</span>
            </Link>
          ) : signedIn ? (
            <a className="button" href="#fillo">
              Llogaria jote <span aria-hidden="true">↓</span>
            </a>
          ) : (
            <>
              <a className="button" href="#fillo">
                {centre ? `Apliko te Qendra ${centre.municipality}` : "Fillo aplikimin"}{" "}
                <span aria-hidden="true">↓</span>
              </a>
              <Link className="text-link" href="/login?return_to=/portal">
                Kam një llogari
              </Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}
