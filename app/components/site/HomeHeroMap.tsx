"use client";

import { useState, type CSSProperties } from "react";
import { SafeLink as Link } from "../SafeLink";
import type { AccountNextStep } from "../SiteChrome";
import { chooseMunicipality } from "./chooseMunicipality";
import { followPointer, MAPPED_CENTRES, MapLayers, MIDDLE } from "./CountryMap";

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
  const centre = MAPPED_CENTRES.find((item) => item.municipality === chosen) ?? null;
  const light = centre ?? MIDDLE;

  function choose(municipality: string) {
    const value = chosen === municipality ? "" : municipality;
    setChosen(value);
    chooseMunicipality(value);
  }

  return (
    <>
      <form
        className="hm-map"
        action="/#kerko-qendren"
        aria-label="Zgjidh Qendrën në hartë"
        data-chosen={centre ? "" : undefined}
        style={{ "--x": `${light.x}%`, "--y": `${light.y}%` } as CSSProperties}
        onPointerMove={followPointer}
      >
        <MapLayers wave={chosen} />
        {MAPPED_CENTRES.map((item) => (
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
