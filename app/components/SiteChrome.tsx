import type { ReactNode } from "react";
import { SafeLink as Link } from "./SafeLink";
import { publicContent, type PublicPagePath } from "@/lib/content";
import { OFFICIAL_LINKS } from "@/lib/official-links";
import { PublicMobileNavigation } from "./PublicMobileNavigation";
import { OfficialLink } from "./site/OfficialLink";
import { LogoutControl, SignedOutNotice } from "./LogoutControl";
import type { StaffModule } from "./staffModules";

/** What the public pages need to know about the person who is signed in. */
export type PublicSession = {
  displayName: string;
  email: string;
  /** True for an account with an administrative role; it opens the administration instead of the portal. */
  admin: boolean;
  /** The console modules its roles open, so a page links to a module only for an account that can open it. */
  adminModules: StaffModule[];
  signOutHref: string;
};

/** The way forward the home page offers a signed-in person, worded for where the account stands. */
export type AccountNextStep = {
  href: string;
  label: string;
  title: string;
  body: string;
  secondary?: { href: string; label: string };
};

export function ConceptBar() {
  // Phones get a shorter wording that stays on one line; exactly one of the two is rendered at a time.
  return (
    <aside className="concept-ribbon" aria-label="Mjedisi i testimit">
      <span className="concept-ribbon-full">MJEDIS PUBLIK QA · MOS PËRDOR TË DHËNA PERSONALE REALE</span>
      <span className="concept-ribbon-short">MJEDIS QA · PA TË DHËNA REALE</span>
    </aside>
  );
}

export function ProvisionalMark({ compact = false }: { compact?: boolean }) {
  return (
    // The name starts with the visible words, so speech input finds the link by what it shows; narrow screens hide the
    // words, so the name cannot rely on them.
    <a
      className="wordmark"
      href="/"
      aria-label={
        compact
          ? "Platforma e Anëtarësimit — kreu"
          : "Platforma e Anëtarësimit — koncept për Lëvizjen VETËVENDOSJE! — kreu"
      }
    >
      <span aria-hidden="true" className="wordmark-mark vv-logo-mark">
        <img src="/vv-logo-mark.png" alt="" width="42" height="42" />
      </span>
      {!compact && (
        <span>
          <strong>Platforma e Anëtarësimit</strong> <small>Koncept për Lëvizjen VETËVENDOSJE!</small>
        </span>
      )}
    </a>
  );
}

/** Where the main action of the header leads for the person who is signed in. */
function homeOf(session: PublicSession) {
  return session.admin ? { href: "/admin", label: "Administrata" } : { href: "/portal", label: "Portali im" };
}

export function PublicHeader({
  session = null,
  current,
}: {
  session?: PublicSession | null;
  /** The page being read; its link in the navigation is marked as the current page. */
  current?: PublicPagePath;
}) {
  return (
    <header className="site-header">
      <ProvisionalMark />
      <nav className="desktop-public-nav" aria-label="Navigimi kryesor">
        {publicContent.sq.nav.map((item) => (
          <a href={item.href} key={item.href} aria-current={item.href === current ? "page" : undefined}>
            {item.label}
          </a>
        ))}
      </nav>
      <a className="header-donations" href="/donacione">
        <span>Donacione</span>
        <small>Kontribuo edhe ti</small>
      </a>
      <div className="header-actions">
        <PublicMobileNavigation session={session} current={current} />
        {session ? (
          <>
            <span className="header-account">
              <small>Je kyçur si</small>
              <strong>{session.displayName}</strong>
            </span>
            <LogoutControl className="header-login" href={session.signOutHref}>
              Dil
            </LogoutControl>
            <Link className="button button-small" href={homeOf(session).href}>
              {homeOf(session).label}
            </Link>
          </>
        ) : (
          <>
            <Link className="header-login" href="/login?return_to=/portal">
              Hyr
            </Link>
            {/* The landing card is the one registration form that also asks for the municipality. */}
            <Link className="button button-small" href="/#fillo">
              Apliko
            </Link>
          </>
        )}
      </div>
    </header>
  );
}

export function PublicFooter({ session = null }: { session?: PublicSession | null }) {
  return (
    <footer className="public-footer">
      <div className="footer-top" id="footer-navigation" tabIndex={-1}>
        <div className="footer-brand">
          <ProvisionalMark />
          <p>
            Llogaria, aplikimi dhe lidhja me organizimin lokal, në një hapësirë. Koncept demonstrues me të
            dhëna fiktive, që kërkon miratim para përdorimit zyrtar.
          </p>
          <OfficialLink href={OFFICIAL_LINKS.home}>Faqja zyrtare e Lëvizjes</OfficialLink>
        </div>
        <nav aria-label="Platforma">
          <h2>Platforma</h2>
          {publicContent.sq.nav.map((item) => (
            <a href={item.href} key={item.href}>
              {item.label}
            </a>
          ))}
          <a href="/donacione">Donacione</a>
        </nav>
        {/* The movement's own content stays on its own site; this concept only links to it. */}
        <nav aria-label="Faqja zyrtare e Lëvizjes">
          <h2>Faqja zyrtare</h2>
          <OfficialLink href={OFFICIAL_LINKS.statute}>Statuti</OfficialLink>
          <OfficialLink href={OFFICIAL_LINKS.news}>Lajme</OfficialLink>
          <OfficialLink href={OFFICIAL_LINKS.programme}>Alternativa</OfficialLink>
          <OfficialLink href={OFFICIAL_LINKS.financialReports}>Raportet financiare</OfficialLink>
        </nav>
        <nav aria-label="Rregullat dhe privatësia">
          <h2>Rregullat</h2>
          <Link href="/legal#privacy">Privatësia</Link>
          <Link href="/legal#communications">Komunikimi</Link>
          <Link href="/legal#contributions">Rregullat e kontributeve</Link>
          <Link href="/legal#terms">Kushtet e mjedisit QA</Link>
          <Link href="/legal#conduct">Kodi i sjelljes</Link>
          <Link href="/legal#accessibility">Qasshmëria</Link>
        </nav>
        <nav aria-label="Llogaria">
          <h2>Llogaria</h2>
          {session ? (
            <>
              <Link href={homeOf(session).href}>{homeOf(session).label}</Link>
              {!session.admin && <Link href="/portal#requests">Kërkesat e mia në portal</Link>}
              {!session.admin && <Link href="/aktivizo">Aktivizo llogarinë</Link>}
              <LogoutControl href={session.signOutHref}>Dil</LogoutControl>
            </>
          ) : (
            <>
              <Link href="/login?return_to=/portal">Hyr në portal</Link>
              <Link href="/#fillo">Krijo llogari</Link>
              {/* The fragment travels inside return_to, so the member lands on the section after signing in. */}
              <Link href="/login?return_to=%2Fportal%23requests">Kërkesat e mia në portal</Link>
              <Link href="/login?return_to=%2Faktivizo">Aktivizo llogarinë</Link>
              <Link href="/login?mode=admin&return_to=/admin">Administrata</Link>
            </>
          )}
        </nav>
      </div>
      <div className="footer-bottom">
        <span>© 2026 Platforma e Anëtarësimit</span>
        <span>Mjedis publik QA · përmbajtja dhe regjistri organizativ kërkojnë miratim para lansimit.</span>
        <span className="footer-credit">
          Fotografia e Albin Kurtit është dokumentare. Fotografitë e tjera janë ilustruese.
          Ky koncept nuk është faqe zyrtare e Lëvizjes.
        </span>
      </div>
    </footer>
  );
}

/**
 * The frame every public page shares: a skip link, the QA ribbon, the header
 * and the footer as landmarks beside the page's own <main>.
 */
export function PublicFrame({
  session = null,
  current,
  className,
  mainClassName,
  children,
}: {
  session?: PublicSession | null;
  /** The page of the navigation being read, such as "/levizja"; the home page and others pass none. */
  current?: PublicPagePath;
  className?: string;
  mainClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className={["public-page", "landing-v2", className].filter(Boolean).join(" ")}>
      <a className="skip-to-content" href="#main-content">
        Kalo te përmbajtja
      </a>
      <ConceptBar />
      <PublicHeader session={session} current={current} />
      <main id="main-content" tabIndex={-1} className={mainClassName}>
        <SignedOutNotice className="signed-out-region" />
        {children}
      </main>
      <PublicFooter session={session} />
    </div>
  );
}
