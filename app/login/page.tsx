import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConceptBar, ProvisionalMark } from "../components/SiteChrome";
import {
  chatGPTSignInPath,
  chatGPTSignOutPath,
  getChatGPTUser,
  isAdminUser,
  isHostingerRuntime,
} from "../chatgpt-auth";
import { HostingerLoginForm } from "../hostinger-login/HostingerLoginForm";
import { LogoutControl, SignedOutNotice } from "../components/LogoutControl";
import { LOGIN_TITLES, isAdministrationPath } from "./destination";
import { addressedProblem } from "./addressed-problem";

export const dynamic = "force-dynamic";

/** Each tab has its own title, so the browser's tabs and history say which one is open. */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}): Promise<Metadata> {
  const { mode } = await searchParams;
  return {
    title:
      mode === "register"
        ? LOGIN_TITLES.register
        : mode === "admin"
          ? LOGIN_TITLES.admin
          : LOGIN_TITLES.login,
    robots: { index: false, follow: false },
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    return_to?: string;
    mode?: string;
    email?: string;
    problem?: string;
    field?: string;
    wait?: string;
  }>;
}) {
  const params = await searchParams;
  const user = await getChatGPTUser();
  const returnTo = safeReturnTo(params.return_to);
  const initialMode = params.mode === "register" ? "register" : params.mode === "admin" ? "admin" : "login";
  const initialEmail = typeof params.email === "string" ? params.email.slice(0, 254) : "";

  if (!user && !isHostingerRuntime()) {
    const sitesReturnTo =
      initialMode === "register"
        ? "/apliko"
        : initialMode === "admin"
          ? "/admin"
          : returnTo === "/login"
            ? "/portal"
            : returnTo;
    redirect(chatGPTSignInPath(sitesReturnTo));
  }

  // Someone who is already signed in goes straight to the page they asked for.
  // An administrative account belongs in the administration and a member account
  // everywhere else; a request for the other side is explained instead of followed.
  const admin = user ? isAdminUser(user) : false;
  const asksForAdministration =
    isAdministrationPath(returnTo) || (returnTo === "/login" && initialMode === "admin");
  const mismatch = admin ? returnTo !== "/login" && !isAdministrationPath(returnTo) : asksForAdministration;
  if (user && returnTo !== "/login" && !mismatch) redirect(returnTo);
  const afterSignOut = mismatch
    ? `/login?mode=${admin ? "login" : "admin"}&return_to=${encodeURIComponent(admin ? returnTo : "/admin")}`
    : "/login";

  return (
    <div className="login-page">
      <a className="skip-to-content" href="#main-content">
        Kalo te përmbajtja
      </a>
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <a href="/">Kthehu në faqen kryesore</a>
      </header>
      <main id="main-content" tabIndex={-1}>
        <SignedOutNotice className="signed-out-region" />
        {user ? (
          <section className="session-gateway" aria-labelledby="session-gateway-title">
            <div className="session-identity">
              <span className="section-kicker">SEANCË AKTIVE</span>
              <h1 id="session-gateway-title">Je kyçur.</h1>
              <p>
                <strong>{user.displayName}</strong>
                <span>{user.email}</span>
              </p>
            </div>
            {mismatch && (
              <p className="session-note" role="status">
                {admin
                  ? "Kjo është llogari administrative. Portali dhe aplikimi hapen me llogari anëtari: dil dhe hyr me të."
                  : "Kjo është llogari anëtari dhe nuk e hap administratën. Për administratën dil dhe hyr te skeda “Administrata” me llogarinë që ta ka caktuar serveri."}
              </p>
            )}
            <div className="session-actions">
              <a className="button" href={isAdminUser(user) ? "/admin" : "/portal"}>
                {admin ? "Hap administratën" : "Hap portalin"} <span aria-hidden="true">→</span>
              </a>
              {!admin && (
                <a className="button button-outline" href="/apliko">
                  Vazhdo te aplikimi
                </a>
              )}
              <LogoutControl className="text-link" href={chatGPTSignOutPath(afterSignOut)}>
                Dil dhe përdor një llogari tjetër
              </LogoutControl>
            </div>
          </section>
        ) : (
          <HostingerLoginForm
            returnTo={returnTo}
            initialMode={initialMode}
            initialEmail={initialEmail}
            initialProblem={addressedProblem(params.problem, params.wait, initialMode, params.field)}
            hasReturnTo={Boolean(params.return_to) && returnTo !== "/login"}
          />
        )}
      </main>
    </div>
  );
}

function safeReturnTo(value?: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/login";
  try {
    const parsed = new URL(value, "https://app.local");
    if (
      parsed.origin !== "https://app.local" ||
      // Dot segments can collapse into a leading "//", which a browser reads as another host.
      parsed.pathname.startsWith("//") ||
      parsed.pathname === "/login" ||
      parsed.pathname === "/api/hostinger-auth" ||
      parsed.pathname === "/hostinger-login"
    )
      return "/login";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/login";
  }
}
