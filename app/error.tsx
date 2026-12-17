"use client";

import { useEffect, useRef } from "react";
import { Art } from "./components/Art";
import { ConceptBar, ProvisionalMark } from "./components/SiteChrome";

/**
 * Shown when a page fails while it is being drawn. The technical message stays
 * in the server log; the person gets one sentence, a retry and a way back.
 */
export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="public-page status-shell">
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <a href="/">Kthehu në faqen kryesore</a>
      </header>
      <main id="main-content" className="status-page">
        <section className="status-card status-card-pictured" role="alert" aria-labelledby="status-title">
          <div className="status-copy">
            <span className="section-kicker">DIÇKA NUK SHKOI SIÇ DUHET</span>
            <h1 id="status-title" ref={heading} tabIndex={-1}>
              Kjo faqe nuk u hap.
            </h1>
            <p>Gabim nga ana jonë. Ajo që ke ruajtur nuk preket; provo përsëri pas pak.</p>
            <div className="status-actions">
              <button className="button" type="button" onClick={() => reset()}>
                Provo përsëri
              </button>
              <a className="button button-outline" href="/">
                Kthehu në faqen kryesore
              </a>
            </div>
          </div>
          <div className="vs-frame status-art">
            <Art
              name="punetoria"
              eager
              sizes="(max-width: 860px) calc(100vw - 50px), (max-width: 1200px) 44vw, 520px"
            />
          </div>
        </section>
      </main>
    </div>
  );
}
