"use client";

import { ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccountMenu } from "./AccountMenu";
import { CommandPalette, PaletteCommand } from "./CommandPalette";
import { LogoutControl, LogoutFailureNotice, logoutMessage, signOut } from "./LogoutControl";
import { ShellIcon } from "./ShellIcon";
import { ConceptBar, ProvisionalMark } from "./SiteChrome";
import { moduleMeta } from "./shellModules";
import { useModalOverlay } from "./useModalOverlay";

export type ShellNavItem = { id: string; label: string; short: string; count?: number };

type ProductShellProps = {
  variant: "member" | "admin";
  active: string;
  onChange: (id: string) => void;
  nav: ShellNavItem[];
  title: string;
  subtitle: string;
  profile: { initials: string; name: string; role: string };
  logoutHref: string;
  notificationCount?: number;
  /** Items of the screen's own data the palette also finds, listed after the modules. The console passes none. */
  commands?: PaletteCommand[];
  children: ReactNode;
};

/* The phone bar holds five places; with more modules the last one opens the rest. */
const BAR_PLACES = 5;

const noSubscription = () => () => {};
const isApplePlatform = () => /Mac|iPhone|iPad/.test(navigator.platform);

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function Badge({ count, noun }: { count?: number; noun: string }) {
  if (!count || count < 1) return null;
  return (
    <span className="shell-badge">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {noun}</span>
    </span>
  );
}

export function ProductShell({
  variant,
  active,
  onChange,
  nav,
  title,
  subtitle,
  profile,
  logoutHref,
  notificationCount = 0,
  commands = [],
  children,
}: ProductShellProps) {
  const [overlay, setOverlay] = useState<"none" | "palette" | "more">("none");
  const [logoutError, setLogoutError] = useState("");
  const contentRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const visited = useRef(false);
  const baseTitle = useRef("");
  const applePlatform = useSyncExternalStore(noSubscription, isApplePlatform, () => false);

  const member = variant === "member";
  const areaName = member ? "Portali" : "Admin";
  const badgeNoun = (id: string) => moduleMeta(variant, id).badge ?? "në pritje";
  const barNav = nav.length > BAR_PLACES ? nav.slice(0, BAR_PLACES - 1) : nav;
  const moreNav = nav.length > BAR_PLACES ? nav.slice(BAR_PLACES - 1) : [];
  const moreCount = moreNav.reduce((sum, item) => sum + (item.count ?? 0), 0);
  const has = (id: string) => nav.some((item) => item.id === id);
  const quickTarget = member ? "notifications" : "security";
  const profileTarget = member && has("privacy") ? "privacy" : null;
  const activeLabel = nav.find((item) => item.id === active)?.label ?? "";

  // Ctrl/⌘ K toggles the palette anywhere; a bare slash opens it outside form fields.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOverlay((current) => (current === "palette" ? "none" : "palette"));
      } else if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isTyping(event.target)
      ) {
        event.preventDefault();
        setOverlay("palette");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Opening another module is a page change for assistive technology: the
  // document title names the module and focus moves to its heading.
  useEffect(() => {
    baseTitle.current ||= document.title;
    document.title = activeLabel ? `${activeLabel} · ${baseTitle.current}` : baseTitle.current;
  }, [activeLabel]);

  useEffect(() => {
    if (!visited.current) {
      visited.current = true;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
  }, [active]);

  function openModule(id: string) {
    onChange(id);
    setOverlay("none");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // The account menu and the palette sign out from here, so a failure can be
  // reported in the shell after the menu or the palette has already closed.
  function leaveAccount() {
    setOverlay("none");
    setLogoutError("");
    signOut(logoutHref).catch((caught) => setLogoutError(logoutMessage(caught)));
  }

  function paletteCommands(): PaletteCommand[] {
    const leave = (href: string) => () => window.location.assign(href);
    const modules = nav.map((item) => {
      const meta = moduleMeta(variant, item.id);
      return {
        id: `module-${item.id}`,
        group: "Modulet",
        label: item.label,
        hint: meta.hint,
        keywords: `${item.short} ${meta.keywords}`,
        icon: meta.icon,
        badge: item.count
          ? `${item.count > 99 ? "99+" : item.count} ${meta.badge ?? "në pritje"}`
          : undefined,
        current: item.id === active,
        run: () => openModule(item.id),
      };
    });
    const actions: PaletteCommand[] = [
      {
        id: "public-site",
        group: "Veprime",
        label: "Faqja publike",
        hint: "Kthehu te faqja kryesore e platformës",
        keywords: "kreu ballina dalje sajti",
        icon: "globe",
        run: leave("/"),
      },
      {
        id: "donations",
        group: "Veprime",
        label: "Donacione",
        hint: "Faqja publike e kontributeve vullnetare",
        keywords: "kontribo kontribut dhuro pagesë",
        icon: "wallet",
        run: leave("/donacione"),
      },
      {
        id: "legal",
        group: "Veprime",
        label: "Privatësia dhe kushtet",
        hint: "Dokumentet ligjore të konceptit",
        keywords: "ligjore kushtet e përdorimit politika pëlqimi",
        icon: "document",
        run: leave("/legal"),
      },
      {
        id: "sign-out",
        group: "Veprime",
        label: "Dil nga llogaria",
        hint: "Mbyll seancën në këtë pajisje",
        keywords: "dalje çkyçu logout shkëputu",
        icon: "logout",
        run: leaveAccount,
      },
    ];
    // An item opens its own screen; the palette closes first, as it does for a module.
    const items = commands.map((command) => ({
      ...command,
      run: () => {
        setOverlay("none");
        command.run();
      },
    }));
    return [...modules, ...items, ...actions];
  }

  return (
    <div className={`product-shell ${variant}`}>
      <a
        className="skip-to-content"
        href="#module-content"
        onClick={(event) => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        Kalo te përmbajtja
      </a>
      <div className="product-grid" inert={overlay !== "none" || undefined}>
        <aside className="product-sidebar" aria-label={member ? "Portali i anëtarit" : "Administrata"}>
          <div className="sidebar-brand">
            <ProvisionalMark compact />
            <span>
              <strong>{areaName}</strong>
              <small>Mjedis QA</small>
            </span>
          </div>
          <nav aria-label="Modulet">
            {nav.map((item) => (
              <button
                type="button"
                aria-current={active === item.id ? "page" : undefined}
                key={item.id}
                onClick={() => openModule(item.id)}
              >
                <ShellIcon name={moduleMeta(variant, item.id).icon} />
                <b>{item.label}</b>
                <Badge count={item.count} noun={badgeNoun(item.id)} />
              </button>
            ))}
          </nav>
          <div className="sidebar-foot">
            <div className="sidebar-profile">
              <span aria-hidden="true">{profile.initials}</span>
              <div>
                <strong>{profile.name}</strong>
                <small>{profile.role}</small>
              </div>
            </div>
            <a className="sidebar-exit" href="/">
              <ShellIcon name="globe" size={18} />
              Faqja publike
            </a>
            <LogoutControl className="sidebar-exit" href={logoutHref}>
              <ShellIcon name="logout" size={18} />
              Dil nga llogaria
            </LogoutControl>
          </div>
        </aside>
        <div className="product-column">
          <ConceptBar />
          <header className="product-topbar">
            <div className="topbar-brand">
              <ProvisionalMark compact />
              <strong>{areaName}</strong>
            </div>
            <button
              className="topbar-search"
              type="button"
              aria-haspopup="dialog"
              aria-keyshortcuts="Control+K Meta+K"
              onClick={() => setOverlay("palette")}
            >
              <ShellIcon name="search" />
              <span>Kërko ose shko te…</span>
              <kbd aria-hidden="true">{applePlatform ? "⌘ K" : "Ctrl K"}</kbd>
            </button>
            <div className="topbar-actions">
              {has(quickTarget) && (
                <button
                  className="topbar-action"
                  type="button"
                  aria-current={active === quickTarget ? "page" : undefined}
                  onClick={() => openModule(quickTarget)}
                >
                  <ShellIcon name={member ? "bell" : "lock"} />
                  <span>{member ? "Njoftimet" : "Auditi"}</span>
                  <Badge count={notificationCount} noun="të palexuara" />
                </button>
              )}
              <AccountMenu profile={profile}>
                {profileTarget && (
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    onClick={() => openModule(profileTarget)}
                  >
                    <ShellIcon name="user" size={18} />
                    Profili dhe privatësia
                  </button>
                )}
                <a role="menuitem" tabIndex={-1} href="/">
                  <ShellIcon name="globe" size={18} />
                  Faqja publike
                </a>
                <button type="button" role="menuitem" tabIndex={-1} onClick={leaveAccount}>
                  <ShellIcon name="logout" size={18} />
                  Dil nga llogaria
                </button>
              </AccountMenu>
            </div>
          </header>
          {logoutError ? (
            <LogoutFailureNotice message={logoutError} onDismiss={() => setLogoutError("")} />
          ) : null}
          <main ref={contentRef} className="product-main" id="module-content" tabIndex={-1}>
            <header className="product-header">
              <span className="product-breadcrumb">{member ? "Portali im" : "Qendra operative"}</span>
              <h1 ref={headingRef} tabIndex={-1}>
                {title}
              </h1>
              <p>{subtitle}</p>
            </header>
            <div className="product-content">{children}</div>
          </main>
        </div>
      </div>
      <nav className="mobile-product-nav" aria-label="Modulet" inert={overlay !== "none" || undefined}>
        {barNav.map((item) => (
          <button
            type="button"
            aria-current={active === item.id ? "page" : undefined}
            onClick={() => openModule(item.id)}
            key={item.id}
          >
            <span className="bar-icon">
              <ShellIcon name={moduleMeta(variant, item.id).icon} size={22} />
              <Badge count={item.count} noun={badgeNoun(item.id)} />
            </span>
            <b>{item.short}</b>
          </button>
        ))}
        {moreNav.length > 0 && (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-current={moreNav.some((item) => item.id === active) ? "true" : undefined}
            onClick={() => setOverlay("more")}
          >
            <span className="bar-icon">
              <ShellIcon name="grid" size={22} />
              <Badge count={moreCount} noun="në modulet e tjera" />
            </span>
            <b>Tjera</b>
          </button>
        )}
      </nav>
      {overlay === "more" && (
        <MoreSheet onClose={() => setOverlay("none")}>
          {moreNav.map((item) => (
            <button
              type="button"
              aria-current={active === item.id ? "page" : undefined}
              key={item.id}
              onClick={() => openModule(item.id)}
            >
              <ShellIcon name={moduleMeta(variant, item.id).icon} />
              <span>{item.label}</span>
              <Badge count={item.count} noun={badgeNoun(item.id)} />
            </button>
          ))}
          <div className="sheet-links">
            <a href="/">
              <ShellIcon name="globe" />
              <span>Faqja publike</span>
            </a>
            <LogoutControl href={logoutHref}>
              <ShellIcon name="logout" />
              <span>Dil nga llogaria</span>
            </LogoutControl>
          </div>
        </MoreSheet>
      )}
      {overlay === "palette" && (
        <CommandPalette commands={paletteCommands()} onClose={() => setOverlay("none")} />
      )}
    </div>
  );
}

/* The bottom sheet behind "Tjera": the modules that do not fit in the phone bar. */
function MoreSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const surface = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useModalOverlay(surface, onClose, closeButton);
  return (
    <div className="mobile-more-backdrop">
      <button
        className="overlay-dismiss"
        type="button"
        tabIndex={-1}
        aria-label="Mbyll menynë"
        onClick={onClose}
      />
      <section
        ref={surface}
        className="mobile-more-menu"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-more-title"
      >
        <header>
          <h2 id="mobile-more-title">Modulet e tjera</h2>
          <button ref={closeButton} type="button" aria-label="Mbyll menynë" onClick={onClose}>
            <ShellIcon name="close" />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
