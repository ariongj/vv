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
import { HostingerLoginForm, type AddressedProblem } from "../hostinger-login/HostingerLoginForm";
import { LogoutControl, SignedOutNotice } from "../components/LogoutControl";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Hyrja — Platforma e Anëtarësimit",
  robots: { index: false, follow: false },
};

const PORTAL_SECTIONS: Record<string, string> = {
  events: "Ngjarjet",
  notifications: "Njoftimet",
  ideas: "Idetë dhe propozimet",
  voting: "Votimet",
  volunteer: "Vullnetarizmi",
  contributions: "Kontributet",
  privacy: "Profili dhe privatësia",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    return_to?: string;
    mode?: string;
    email?: string;
    problem?: string;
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
            initialProblem={addressedProblem(params.problem, params.wait, initialMode)}
            destination={params.return_to ? destinationName(returnTo) : null}
          />
        )}
      </main>
    </div>
  );
}

/**
 * The refusal of a form sent without script, named by its kind in the address.
 * Only fixed sentences are shown, so a link cannot put its own words on this page.
 */
function addressedProblem(
  problem: string | undefined,
  wait: string | undefined,
  mode: "login" | "register" | "admin",
): AddressedProblem | null {
  const title = mode === "register" ? "Llogaria nuk u krye." : "Hyrja nuk u krye.";
  const minutes = Math.min(Math.max(Math.trunc(Number(wait) || 0), 0), 1440);
  const later =
    minutes > 1
      ? `pas rreth ${minutes} minutash`
      : minutes === 1
        ? "pas rreth një minute"
        : "pas pak minutash";
  switch (problem) {
    case "credentials":
      return {
        title,
        message:
          mode === "admin"
            ? "Emaili ose fjalëkalimi nuk është i saktë për administratën. Llogaritë e anëtarëve hyjnë te skeda “Hyr si anëtar”."
            : "Emaili ose fjalëkalimi nuk është i saktë.",
      };
    case "exists":
      return {
        title: "Kjo llogari ekziston.",
        message: "Hyr me fjalëkalimin që zgjodhe kur e krijove, ose përdor një adresë tjetër testimi.",
        offerSignIn: true,
      };
    case "invalid":
      return {
        title,
        message:
          mode === "register"
            ? "Kontrollo fushat: emri me shkronja, një adresë që mbaron me @example.com dhe një fjalëkalim me së paku 12 shenja, me shkronjë të madhe e të vogël, shifër dhe simbol."
            : "Plotëso emailin dhe fjalëkalimin.",
      };
    case "limited":
      return { title, message: `Shumë tentime nga ky shfletues. Provo përsëri ${later}.` };
    case "locked":
      return {
        title,
        message: `Kjo llogari është mbyllur përkohësisht pas disa tentimeve. Provo përsëri ${later}.`,
      };
    case "refused":
      return {
        title,
        message:
          mode === "register"
            ? "Kjo adresë nuk mund të përdoret për një llogari anëtari."
            : "Kërkesa nuk u pranua. Hap faqen e hyrjes nga kjo platformë dhe provo përsëri.",
      };
    case "busy":
      return {
        title,
        message: "Kapaciteti i llogarive të testimit është plotësuar. Kontakto ekipin e testimit.",
      };
    case "failed":
      return { title, message: "Kërkesa nuk përfundoi. Provo përsëri." };
    default:
      return null;
  }
}

function isAdministrationPath(path: string) {
  return /^\/admin(?:[/?#]|$)/u.test(path);
}

/** The page a visitor was on their way to, in words, so the sign-in card can say why it appeared. */
function destinationName(returnTo: string): string | null {
  const [path, fragment = ""] = returnTo.split("#");
  const pathname = path.split("?")[0];
  if (pathname === "/apliko") return "Aplikimi për anëtarësim";
  if (pathname === "/aktivizo") return "Aktivizimi i llogarisë";
  if (isAdministrationPath(pathname)) return "Administrata";
  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    const section = PORTAL_SECTIONS[fragment];
    return section ? `Portali i anëtarit · ${section}` : "Portali i anëtarit";
  }
  return null;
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
