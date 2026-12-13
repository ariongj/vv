import type { ReactNode } from "react";
import { ConceptBar, ProvisionalMark } from "../components/SiteChrome";

/** The frame of a page that shows where an account stands instead of the wizard. */
export function AccountStatusPage({
  home,
  children,
}: {
  home: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="apply-page">
      <a className="skip-to-content" href="#main-content">
        Kalo te përmbajtja
      </a>
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <a href={home.href}>{home.label}</a>
      </header>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
