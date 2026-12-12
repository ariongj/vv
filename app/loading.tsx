import { ConceptBar, ProvisionalMark } from "./components/SiteChrome";

/** Shown while a page is still being prepared on a slow connection. */
export default function Loading() {
  return (
    <div className="public-page status-shell">
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <a href="/">Kthehu në faqen kryesore</a>
      </header>
      <main id="main-content" className="status-page">
        <section className="status-card" role="status" aria-live="polite">
          <span className="status-spinner" aria-hidden="true" />
          <h1>Duke hapur faqen…</h1>
          <p>Zakonisht zgjat vetëm një çast. Nëse nuk hapet, kthehu në faqen kryesore dhe provo përsëri.</p>
        </section>
      </main>
    </div>
  );
}
