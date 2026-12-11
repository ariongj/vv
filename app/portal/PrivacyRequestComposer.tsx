"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

const requestLabels: Record<string, string> = {
  correction: "Korrigjo të dhënat",
  export: "Kërko kopjen e të dhënave",
  withdrawal: "Kërko tërheqjen",
  contact: "Kontakto ekipin e privatësisë",
};
export function PrivacyRequestComposer({
  type,
  onBack,
  onSave,
}: {
  type: string;
  onBack: () => void;
  onSave: (details: string) => Promise<string>;
}) {
  const [details, setDetails] = useState(""),
    [confirming, setConfirming] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [reference, setReference] = useState("");
  const heading = useRef<HTMLHeadingElement>(null),
    saving = useRef(false);
  useEffect(() => {
    heading.current?.focus();
  }, [confirming, reference]);
  const needsDetails = type === "correction" || type === "contact";
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (needsDetails && details.trim().length < 10) {
      setError("Përshkruaj kërkesën me të paktën 10 karaktere.");
      return;
    }
    if (!confirming) {
      setConfirming(true);
      return;
    }
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    try {
      setReference(await onSave(details.trim()));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kërkesa nuk u ruajt. Teksti yt mbetet këtu.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }
  return (
    <section className="request-workspace">
      <button className="text-link" type="button" onClick={onBack} disabled={pending}>
        ← Qendra e privatësisë
      </button>
      <div className="request-layout">
        <div className="request-main">
          <span className="section-kicker">
            {reference ? "KËRKESA U RUAJT" : confirming ? "KONTROLLO DHE DËRGO" : "PËRSHKRUAJ KËRKESËN"}
          </span>
          <h2 ref={heading} tabIndex={-1}>
            {reference ? "Tani ke një referencë të qartë." : requestLabels[type] || requestLabels.contact}
          </h2>
          {reference ? (
            <div className="request-success" role="status">
              <span aria-hidden="true">✓</span>
              <p>
                Ekipi i privatësisë e merr kërkesën bashkë me përshkrimin tënd. Statusin e ndjek në portal.
              </p>
              <strong>{reference}</strong>
              <button type="button" className="button" onClick={onBack}>
                Shiko kërkesat e mia →
              </button>
            </div>
          ) : (
            <form onSubmit={submit}>
              <p>
                {type === "correction"
                  ? "Trego fushën e pasaktë dhe vlerën që duhet të ketë. Ndryshimi shqyrtohet nga një person i autorizuar."
                  : type === "withdrawal"
                    ? "Kjo krijon një kërkesë për shqyrtim njerëzor. Nuk fshin menjëherë llogarinë ose të dhënat."
                    : type === "export"
                      ? "Ekipi shqyrton kërkesën dhe përgatit kopjen e të dhënave. Ky veprim nuk nis një shkarkim të menjëhershëm."
                      : "Shkruaj pyetjen ose shqetësimin që dëshiron të shqyrtohet."}
              </p>
              {confirming ? (
                <div className="request-review">
                  <span>PËRSHKRIMI QË DO TË DËRGOHET</span>
                  <p>{details.trim() || "Pa shënim shtesë."}</p>
                  <small>Kërkesa i dërgohet vetëm ekipit të autorizuar të privatësisë.</small>
                  <button
                    className="text-link"
                    type="button"
                    disabled={pending}
                    onClick={() => setConfirming(false)}
                  >
                    Ndrysho përshkrimin
                  </button>
                </div>
              ) : (
                <label>
                  Përshkrimi {needsDetails ? "*" : "(opsional)"}
                  <textarea
                    rows={7}
                    maxLength={2000}
                    minLength={needsDetails ? 10 : undefined}
                    required={needsDetails}
                    value={details}
                    onChange={(event) => setDetails(event.target.value)}
                    placeholder={
                      type === "correction"
                        ? "P.sh. Telefoni i testimit është i pasaktë. Duhet të jetë…"
                        : "Shkruaj këtu…"
                    }
                    aria-describedby="request-detail-note"
                  />
                  <small id="request-detail-note">
                    {details.length}/2,000 · Vetëm të dhëna fiktive. Mos vendos fjalëkalime ose dokumente
                    identifikimi.
                  </small>
                </label>
              )}
              {error && (
                <p className="inline-outcome error" role="alert">
                  {error}
                </p>
              )}
              <div className="request-controls">
                <button type="button" onClick={onBack} disabled={pending}>
                  Anulo
                </button>
                <button className="button" disabled={pending}>
                  {pending ? "Duke ruajtur…" : confirming ? "Konfirmo dhe dërgo →" : "Rishiko kërkesën →"}
                </button>
              </div>
            </form>
          )}
        </div>
        <aside className="request-guide">
          <span>ÇFARË NDODH MË PAS</span>
          <ol>
            <li>
              <div>
                <strong>Referencë personale</strong>
                <p>Kërkesa ruhet në llogarinë tënde.</p>
              </div>
            </li>
            <li>
              <div>
                <strong>Shqyrtim njerëzor</strong>
                <p>Roli i privatësisë merr përshkrimin dhe afatin.</p>
              </div>
            </li>
            <li>
              <div>
                <strong>Status i përcjellshëm</strong>
                <p>Kontrollo ecurinë pa e dërguar të njëjtën kërkesë sërish.</p>
              </div>
            </li>
          </ol>
          <small>Mjedis QA · Nuk është procedurë zyrtare.</small>
        </aside>
      </div>
    </section>
  );
}
