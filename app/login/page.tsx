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
import { LogoutControl } from "../components/LogoutControl";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Hyrja — Platforma e Anëtarësimit",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string; mode?: string; email?: string }>;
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

  return (
    <main className="login-page">
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <a href="/">Kthehu në faqen kryesore</a>
      </header>
      {user ? (
        <section className="session-gateway">
          <div>
            <span>SEANCË AKTIVE</span>
            <h1>Je kyçur si {user.displayName}.</h1>
            <p>{user.email}</p>
          </div>
          <div className="session-actions">
            <a className="button" href={isAdminUser(user) ? "/admin" : "/portal"}>
              {isAdminUser(user) ? "Hap administratën" : "Hap portalin"} →
            </a>
            <LogoutControl className="text-link" href={chatGPTSignOutPath(`/login?mode=${initialMode}`)}>
              Dil dhe përdor një llogari tjetër
            </LogoutControl>
          </div>
          <aside>
            <strong>Po kërkon administratën?</strong>
            <p>
              Nëse kjo është llogari anëtari, dil dhe zgjidh skedën “Administrata”. Hapja e një llogarie
              personale nuk jep qasje administrative.
            </p>
          </aside>
        </section>
      ) : (
        <section className="login-experience">
          <div className="login-intro">
            <span className="section-kicker">LLOGARIA JOTE</span>
            <h1>Rikthehu aty ku e le.</h1>
            <p>
              Hyr për të vazhduar aplikimin ose për të hapur portalin. Nëse je këtu për herë të parë, zgjidh
              “Krijo llogari”. Ekipi administrues përdor hyrjen e veçantë.
            </p>
            <div className="login-assurances">
              <article>
                <div>
                  <strong>Fjalëkalim individual</strong>
                  <p>Përdor një fjalëkalim vetëm për këtë llogari testimi.</p>
                </div>
              </article>
              <article>
                <div>
                  <strong>Mbrojtje nga tentimet</strong>
                  <p>Kufizim dhe bllokim i përkohshëm pas hyrjeve të pasakta.</p>
                </div>
              </article>
              <article>
                <div>
                  <strong>Hyrje e veçantë për stafin</strong>
                  <p>Llogaria e anëtarit nuk mund të hapë administratën.</p>
                </div>
              </article>
            </div>
          </div>
          <HostingerLoginForm returnTo={returnTo} initialMode={initialMode} initialEmail={initialEmail} />
        </section>
      )}
    </main>
  );
}

function safeReturnTo(value?: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/login";
  try {
    const parsed = new URL(value, "https://app.local");
    if (
      parsed.origin !== "https://app.local" ||
      parsed.pathname === "/api/hostinger-auth" ||
      parsed.pathname === "/hostinger-login"
    )
      return "/login";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/login";
  }
}
