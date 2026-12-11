import { SafeLink as Link } from "./SafeLink";
import { publicContent } from "@/lib/content";
import { PublicMobileNavigation } from "./PublicMobileNavigation";

export function ConceptBar() {
  return <div className="concept-ribbon">MJEDIS PUBLIK QA · MOS PËRDOR TË DHËNA PERSONALE REALE</div>;
}

export function ProvisionalMark({ compact = false }: { compact?: boolean }) {
  return (
    <a className="wordmark" href="/" aria-label="Kreu — Platforma e Anëtarësimit">
      <span aria-hidden="true" className="wordmark-mark vv-logo-mark">
        <img src="/vv-logo.png" alt="" width="42" height="42" />
      </span>
      {!compact && (
        <span>
          <strong>Platforma e Anëtarësimit</strong>
          <small>Koncept për Lëvizjen VETËVENDOSJE!</small>
        </span>
      )}
    </a>
  );
}

export function PublicHeader() {
  return (
    <header className="site-header">
      <ProvisionalMark />
      <nav className="desktop-public-nav" aria-label="Navigimi kryesor">
        {publicContent.sq.nav.map((item) => (
          <a href={item.href} key={item.href}>
            {item.label}
          </a>
        ))}
      </nav>
      <a className="header-donations" href="/donacione">
        <span>Donacione</span>
        <small>Kontribo edhe ti</small>
      </a>
      <div className="header-actions">
        <PublicMobileNavigation />
        <Link className="header-login" href="/login?return_to=/portal">
          Portali
        </Link>
        <Link className="header-login" href="/login?mode=admin&return_to=/admin">
          Admin
        </Link>
        <span className="language" aria-label="Gjuha: Shqip">
          SQ
        </span>
        <Link className="button button-small" href="/login?mode=register&return_to=/apliko">
          Apliko
        </Link>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="footer-top">
        <div>
          <ProvisionalMark />
          <p>
            Llogaria, aplikimi dhe lidhja me organizimin lokal, në një hapësirë. Koncept demonstrues që kërkon
            miratim para përdorimit zyrtar.
          </p>
        </div>
        <div>
          <h2>Platforma</h2>
          <a href="/#si-funksionon">Si funksionon</a>
          <a href="/#qendrat">Qendrat</a>
          <a href="/#ngjarjet">Ngjarjet</a>
          <Link href="/aktivizo">Aktivizo llogarinë</Link>
        </div>
        <div>
          <h2>Kontrolli yt</h2>
          <Link href="/legal#privacy">Privatësia</Link>
          <Link href="/legal#communications">Preferencat</Link>
          <Link href="/legal#contributions">Rregullat e kontributeve</Link>
          <Link href="/legal#accessibility">Qasshmëria</Link>
        </div>
        <div>
          <h2>Lidhje</h2>
          <a href="https://www.vetevendosje.org/" target="_blank" rel="noreferrer">
            Faqja zyrtare ↗
          </a>
          <Link href="/portal#privacy">Ndihma dhe privatësia</Link>
          <Link href="/login">Hyrja</Link>
          <Link href="/login?mode=admin">Administrata</Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© 2026 Platforma e Anëtarësimit</span>
        <span>Mjedis publik QA · përmbajtja dhe regjistri organizativ kërkojnë miratim para lansimit.</span>
      </div>
    </footer>
  );
}
