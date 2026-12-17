import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { chatGPTSignOutPath, isHostingerRuntime } from "../chatgpt-auth";
import { Art } from "../components/Art";
import { PublicFrame } from "../components/SiteChrome";
import { getPublicSession } from "../components/publicSession";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Dalja nga llogaria — Platforma e Anëtarësimit",
  robots: { index: false, follow: false },
};

/*
 * The address every sign-out control points to. With script the control ends
 * the session itself and this page is never opened. Without script the link
 * lands here, and the button below sends the same request as a plain form.
 */
export default async function SignOutPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string }>;
}) {
  const params = await searchParams;
  const returnTo = safeReturnTo(params.return_to);
  if (!isHostingerRuntime()) redirect(chatGPTSignOutPath(returnTo));
  const session = await getPublicSession();

  return (
    <PublicFrame session={session} mainClassName="status-page">
      <section className="status-card status-card-pictured" aria-labelledby="status-title">
        <div className="status-copy">
          <span className="section-kicker">DALJA</span>
          {session ? (
            <>
              <h1 id="status-title">Dil nga llogaria?</h1>
              <p>Seanca mbyllet në këtë shfletues; llogaria dhe aplikimi mbeten të ruajtura.</p>
              <form className="status-actions" method="post" action="/api/hostinger-auth">
                <input type="hidden" name="action" value="logout" />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button className="button" type="submit">
                  Dil
                </button>
                <a className="button button-outline" href={session.admin ? "/admin" : "/portal"}>
                  Anulo
                </a>
              </form>
            </>
          ) : (
            <>
              <h1 id="status-title">Nuk je i kyçur.</h1>
              <p>Në këtë shfletues nuk ka seancë të hapur.</p>
              <div className="status-actions">
                <a className="button" href="/login">
                  Hyr në llogari
                </a>
                <a className="button button-outline" href="/">
                  Kthehu në faqen kryesore
                </a>
              </div>
            </>
          )}
        </div>
        <div className="vs-frame status-art">
          <Art
            name="mbremja"
            eager
            sizes="(max-width: 860px) calc(100vw - 50px), (max-width: 1200px) 44vw, 520px"
          />
        </div>
      </section>
    </PublicFrame>
  );
}

function safeReturnTo(value?: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/login";
  try {
    const parsed = new URL(value, "https://app.local");
    if (parsed.origin !== "https://app.local" || parsed.pathname.startsWith("//")) return "/login";
    if (["/dil", "/api/hostinger-auth", "/hostinger-login"].includes(parsed.pathname)) return "/login";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/login";
  }
}
