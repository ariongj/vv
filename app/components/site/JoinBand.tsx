import { Art, type ArtName } from "../Art";
import { SafeLink as Link } from "../SafeLink";
import type { AccountNextStep, PublicSession } from "../SiteChrome";

/**
 * The closing band of every public page: the way forward, worded for where the account stands. A visitor
 * is led to the account card on the home page; a signed-in person to the next step of their account
 * (getAccountNextStep), a staff account to the administration. `art` keeps the picture apart from the
 * one the page opened with.
 */
export function JoinBand({
  session,
  next,
  art = "kuvendi",
}: {
  session: PublicSession | null;
  next: AccountNextStep | null;
  art?: ArtName;
}) {
  const forward = session ? next : null;
  return (
    <section
      className={
        forward ? "vs-section vs-band-red vs-join vs-join-account" : "vs-section vs-band-red vs-join"
      }
      aria-labelledby="join-title"
    >
      <div className="vs-join-picture">
        <Art name={art} sizes="(max-width: 860px) 100vw, 56vw" />
      </div>
      <div className="vs-inner vs-join-inner">
        <h2 id="join-title">{forward ? forward.title : "Fillo me një llogari."}</h2>
        <p>
          {forward
            ? forward.body
            : "Llogaria vetë nuk të bën anëtar: aplikimin e shqyrton Qendra e komunës tënde dhe përgjigjen e gjen në portal."}
        </p>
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
