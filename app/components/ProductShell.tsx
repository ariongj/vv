"use client";

import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ConceptBar, ProvisionalMark } from "./SiteChrome";
import { LogoutControl } from "./LogoutControl";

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
  children: ReactNode;
};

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
  children,
}: ProductShellProps) {
  const mobileNav = nav.slice(0, 4);
  const extraNav = nav.slice(4);
  const [searchOpen, setSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const moreCloseRef = useRef<HTMLButtonElement>(null);
  const matches = useMemo(
    () => nav.filter((item) => item.label.toLocaleLowerCase("sq").includes(query.toLocaleLowerCase("sq"))),
    [nav, query],
  );
  const notificationTarget = variant === "member" ? "notifications" : "security";
  const profileTarget = variant === "member" ? "privacy" : "security";

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    moreCloseRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [moreOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMoreOpen(false);
        setSearchOpen((current) => !current);
      }
      if (event.key === "Escape") {
        const wasMore = moreOpen;
        setSearchOpen(false);
        setMoreOpen(false);
        window.setTimeout(() => (wasMore ? moreTriggerRef : searchTriggerRef).current?.focus(), 0);
      }
      if (moreOpen && event.key === "Tab") {
        const items = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input, select, [tabindex="0"]',
        );
        if (!items?.length) return;
        const first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [moreOpen]);

  useEffect(() => {
    const heading = contentRef.current?.querySelector<HTMLElement>("h1");
    heading?.focus({ preventScroll: true });
  }, [active]);

  function openModule(id: string) {
    onChange(id);
    setSearchOpen(false);
    setMoreOpen(false);
    setQuery("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function closeMore() {
    setMoreOpen(false);
    window.setTimeout(() => moreTriggerRef.current?.focus(), 0);
  }

  return (
    <main className={`product-shell ${variant}`}>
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
      <ConceptBar />
      <div className="product-grid" inert={moreOpen || undefined}>
        <aside className="product-sidebar">
          <div className="sidebar-brand">
            <ProvisionalMark compact />
            <span>
              <strong>{variant === "member" ? "PORTALI" : "ADMIN"}</strong>
              <small>Mjedis QA</small>
            </span>
          </div>
          <nav aria-label={variant === "member" ? "Portali i anëtarit" : "Administrata"}>
            {nav.map((item) => (
              <button
                type="button"
                aria-current={active === item.id ? "page" : undefined}
                className={active === item.id ? "active" : ""}
                key={item.id}
                onClick={() => openModule(item.id)}
              >
                <b>{item.label}</b>
                {item.count ? <i>{item.count}</i> : null}
              </button>
            ))}
          </nav>
          <div className="sidebar-profile">
            <span>{profile.initials}</span>
            <div>
              <strong>{profile.name}</strong>
              <small>{profile.role}</small>
            </div>
            <button type="button" aria-label="Cilësimet e profilit" onClick={() => openModule(profileTarget)}>
              •••
            </button>
          </div>
          <a className="sidebar-exit" href="/">
            ← Faqja publike
          </a>
          <LogoutControl className="sidebar-exit" href={logoutHref}>
            Dil nga llogaria
          </LogoutControl>
        </aside>
        <section ref={contentRef} className="product-main" id="module-content" tabIndex={-1}>
          <header className="product-header">
            <div>
              <span className="product-breadcrumb">
                {variant === "member" ? "PORTALI IM" : "QENDRA OPERATIVE"} /
              </span>
              <h1 tabIndex={-1}>{title}</h1>
              <p>{subtitle}</p>
            </div>
            <label className="mobile-module-picker">
              <span className="sr-only">Zgjidh modulin</span>
              <select value={active} onChange={(event) => openModule(event.target.value)}>
                {nav.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="product-header-actions">
              <button
                ref={searchTriggerRef}
                type="button"
                aria-label="Kërko"
                aria-expanded={searchOpen}
                aria-keyshortcuts="Control+k Meta+k"
                onClick={() => setSearchOpen((current) => !current)}
              >
                Kërko <kbd>⌘ K</kbd>
              </button>
              <button
                type="button"
                aria-label={variant === "member" ? "Njoftimet" : "Auditi"}
                onClick={() => openModule(notificationTarget)}
              >
                {variant === "member" ? "Njoftime" : "Auditi"}{" "}
                {notificationCount > 0 && <i>{notificationCount}</i>}
              </button>
              <button
                className="header-avatar"
                type="button"
                aria-label="Hap profilin"
                onClick={() => openModule(profileTarget)}
              >
                {profile.initials}
              </button>
            </div>
          </header>
          {searchOpen && (
            <section className="product-search" aria-label="Kërko modulet">
              <label>
                <span>Kërko në platformë</span>
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="P.sh. privatësia, votimet, ngjarjet…"
                />
              </label>
              <div>
                {matches.length ? (
                  matches.map((item) => (
                    <button type="button" key={item.id} onClick={() => openModule(item.id)}>
                      <strong>{item.label}</strong>
                      <span>Hap modulin →</span>
                    </button>
                  ))
                ) : (
                  <p>Nuk u gjet modul me këtë emër.</p>
                )}
              </div>
              <button className="text-link" type="button" onClick={() => setSearchOpen(false)}>
                Mbyll kërkimin
              </button>
            </section>
          )}
          <div className="product-content">{children}</div>
        </section>
      </div>
      {moreOpen && (
        <div className="mobile-more-backdrop">
          <button
            className="mobile-more-dismiss"
            type="button"
            tabIndex={-1}
            aria-label="Mbyll menynë e moduleve"
            onClick={closeMore}
          />
          <section
            ref={dialogRef}
            className="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-more-title"
          >
            <div>
              <strong id="mobile-more-title">Hapësira jote</strong>
              <button ref={moreCloseRef} type="button" aria-label="Mbyll menynë" onClick={closeMore}>
                ×
              </button>
            </div>
            {extraNav.map((item) => (
              <button
                type="button"
                aria-current={active === item.id ? "page" : undefined}
                key={item.id}
                onClick={() => openModule(item.id)}
              >
                <span>{item.label}</span>
                {item.count ? <i>{item.count}</i> : null}
              </button>
            ))}
            <a href="/">← Faqja publike</a>
            <LogoutControl href={logoutHref}>Dil nga llogaria</LogoutControl>
          </section>
        </div>
      )}
      <nav className="mobile-product-nav" aria-label="Navigimi mobil">
        {mobileNav.map((item) => (
          <button
            type="button"
            aria-current={active === item.id ? "page" : undefined}
            className={active === item.id ? "active" : ""}
            onClick={() => openModule(item.id)}
            key={item.id}
          >
            <b>{item.short}</b>
            {item.count ? <i>{item.count}</i> : null}
          </button>
        ))}
        <button
          ref={moreTriggerRef}
          type="button"
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className={extraNav.some((item) => item.id === active) ? "active" : ""}
          onClick={() => setMoreOpen(true)}
        >
          <b>Tjera</b>
        </button>
      </nav>
    </main>
  );
}
