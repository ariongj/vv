import { SafeLink as Link } from "../SafeLink";
import type { AccountNextStep, PublicSession } from "../SiteChrome";

/**
 * The closing band of every public page: the way forward, worded for where the account stands. A visitor
 * is led to the account card on the home page; a signed-in person to the next step of their account
 * (getAccountNextStep), a staff account to the administration.
 */
export function JoinBand({ session, next }: { session: PublicSession | null; next: AccountNextStep | null }) {
  const forward = session ? next : null;
  return (
    <section className="vs-section vs-band-red vs-join" aria-labelledby="join-title">
      <div className="vs-inner vs-join-inner">
        <div>
          <span className="section-kicker">{forward ? "LLOGARIA JOTE" : "PËRFSHIHU"}</span>
          <h2 id="join-title">{forward ? forward.title : "Aplikimi fillon me një llogari."}</h2>
          <p>
            {forward
              ? forward.body
              : "Krijo llogarinë dhe plotëso aplikimin. Llogaria vetë nuk të bën anëtar: aplikimin e shqyrton Qendra e komunës tënde dhe përgjigjen e gjen në portal."}
          </p>
        </div>
        <div className="vs-actions">
          {forward ? (
            <>
              <Link className="button button-white" href={forward.href}>
                {forward.label} <span aria-hidden="true">→</span>
              </Link>
              {forward.secondary && (
                <Link className="text-link" href={forward.secondary.href}>
                  {forward.secondary.label}
                </Link>
              )}
            </>
          ) : (
            <>
              <Link className="button button-white" href="/#fillo">
                Krijo llogarinë <span aria-hidden="true">→</span>
              </Link>
              <Link className="text-link" href="/login?return_to=/portal">
                Hyr në portal
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
