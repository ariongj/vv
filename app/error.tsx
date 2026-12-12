"use client";

import { useEffect, useRef } from "react";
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
        <section className="status-card" role="alert" aria-labelledby="status-title">
          <span className="section-kicker">DIÇKA NUK SHKOI SIÇ DUHET</span>
          <h1 id="status-title" ref={heading} tabIndex={-1}>
            Kjo faqe nuk u hap.
          </h1>
          <p>
            Ndodhi një gabim nga ana jonë gjatë hapjes së faqes. Ajo që ke ruajtur më parë nuk preket. Provo
            përsëri; nëse përsëritet, kthehu në faqen kryesore dhe provo pak më vonë.
          </p>
          <div className="status-actions">
            <button className="button" type="button" onClick={() => reset()}>
              Provo përsëri
            </button>
            <a className="button button-outline" href="/">
              Kthehu në faqen kryesore
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
