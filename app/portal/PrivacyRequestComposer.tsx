"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { FormField } from "../components/FormField";
import { formatDate, formatNumber } from "@/lib/format";
import { errorText, PortalError, Problem, problemOf } from "./portal-data";
import { ProblemNote } from "./ui";

export type PrivacyRequestType = "export" | "correction" | "withdrawal" | "contact";
/** dueAt: the date by which the team answers, as the data API stored it; absent from an older answer. */
export type SavedPrivacyRequest = { reference: string; existing: boolean; dueAt?: number | null };
/** A stored request as its confirmation shows it. */
export type SentPrivacyRequest = SavedPrivacyRequest & { withText: boolean };

const DETAILS_MIN = 10;
const DETAILS_MAX = 2000;
/** The team answers a privacy request within this many days. */
export const PRIVACY_ANSWER_DAYS = 30;

const forms: Record<
  PrivacyRequestType,
  { title: string; lead: string; label: string; placeholder: string; send: string }
> = {
  export: {
    title: "Kërko një kopje të të dhënave",
    lead: "Ekipi i privatësisë përgatit kopjen e të dhënave që ruhen për ty dhe të njofton kur është gati. Kërkesa nuk nis një shkarkim të menjëhershëm.",
    label: "Shënim për ekipin",
    placeholder: "Për shembull: më nevojiten vetëm të dhënat e profilit.",
    send: "Dërgo kërkesën",
  },
  correction: {
    title: "Kërko korrigjim të të dhënave",
    lead: "Trego cila e dhënë është e pasaktë ose mungon dhe çfarë vlere duhet të ketë. Ndryshimin e bën një person i autorizuar, pasi ta verifikojë.",
    label: "Çfarë duhet korrigjuar",
    placeholder: "Për shembull: numri i telefonit duhet të jetë +383 44 123 456.",
    send: "Dërgo kërkesën",
  },
  withdrawal: {
    title: "Tërhiqu nga anëtarësimi",
    lead: "Kjo hap një kërkesë që e shqyrton një person i ekipit. Asgjë nuk fshihet menjëherë dhe llogaria jote mbetet e hapur derisa të marrësh përgjigje.",
    label: "Arsyeja",
    placeholder: "Nëse dëshiron, trego arsyen e tërheqjes.",
    send: "Dërgo kërkesën për tërheqje",
  },
  contact: {
    title: "Bëj një pyetje për privatësinë",
    lead: "Shkruaj pyetjen ose shqetësimin tënd. E lexon vetëm ekipi i autorizuar i privatësisë.",
    label: "Pyetja jote",
    placeholder: "Për shembull: kush i sheh preferencat e mia të komunikimit?",
    send: "Dërgo pyetjen",
  },
};

export function PrivacyRequestComposer({
  type,
  initialDetails = "",
  template = "",
  sent = null,
  backLabel = "Kërkesat e mia",
  onChange,
  onSent,
  onBack,
  onDone,
  onSave,
}: {
  type: PrivacyRequestType;
  /** Text the form starts with: a draft written earlier, or the start of a sentence to complete. */
  initialDetails?: string;
  /** The start of a sentence another screen prepared; sent unchanged it says nothing and is refused. */
  template?: string;
  /** The confirmation to show when the request was already stored, for example before switching modules. */
  sent?: SentPrivacyRequest | null;
  /** The module the form returns to when it is left unsent; once sent, it leads to the requests. */
  backLabel?: string;
  /** Receives every change, so the draft survives switching modules. */
  onChange?: (details: string) => void;
  /** The request is stored; coming back to the module shows its confirmation, not the form again. */
  onSent?: (sent: SentPrivacyRequest) => void;
  onBack: () => void;
  /** Leaves the confirmation for the list that holds the request. */
  onDone: (reference: string) => void;
  /** Stores the request; rejects with a PortalError. */
  onSave: (type: PrivacyRequestType, details: string) => Promise<SavedPrivacyRequest>;
}) {
  const [details, setDetails] = useState(initialDetails);
  const [understood, setUnderstood] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [consentError, setConsentError] = useState("");
  const [formProblem, setFormProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<SentPrivacyRequest | null>(sent);
  const heading = useRef<HTMLHeadingElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const consent = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const form = forms[type];
  const required = type === "correction" || type === "contact";

  // The module view is replaced by this form, and the form by its
  // confirmation; the heading takes focus so the change is read out.
  useEffect(() => {
    heading.current?.focus();
  }, [saved]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    const text = details.trim();
    setFormProblem(null);
    const problem =
      template.trim() && text === template.trim()
        ? "Plotëso fjalinë e nisur me të dhënat që kërkohen, para se ta dërgosh."
        : required && text.length < DETAILS_MIN
          ? `Përshkruaj kërkesën me të paktën ${DETAILS_MIN} shenja.`
          : text.length > DETAILS_MAX
            ? `Përshkrimi mund të ketë më së shumti ${formatNumber(DETAILS_MAX)} shenja.`
            : "";
    const missingConsent =
      type === "withdrawal" && !understood ? "Shëno që e kupton çfarë nis kjo kërkesë." : "";
    setDetailsError(problem);
    setConsentError(missingConsent);
    if (problem) {
      textarea.current?.focus();
      return;
    }
    if (missingConsent) {
      consent.current?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const stored = { ...(await onSave(type, text)), withText: text.length > 0 };
      setSaved(stored);
      onSent?.(stored);
    } catch (caught) {
      const fallback = "Kërkesa nuk u dërgua. Teksti yt mbetet këtu; provo përsëri.";
      if (caught instanceof PortalError && caught.field === "details") {
        setDetailsError(errorText(caught, fallback));
        textarea.current?.focus();
      } else setFormProblem(problemOf(caught, fallback));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="pt-split pt-request">
      <section className="pt-card" aria-labelledby="pt-request-title">
        <button
          className="pt-link pt-back"
          type="button"
          onClick={() => (saved ? onDone(saved.reference) : onBack())}
          disabled={busy}
        >
          <span aria-hidden="true">←</span> {saved ? "Kërkesat e mia" : backLabel}
        </button>
        {saved ? (
          <div className="pt-request-done">
            <span className="pt-request-mark" aria-hidden="true">
              ✓
            </span>
            <h2 id="pt-request-title" ref={heading} tabIndex={-1}>
              {saved.existing ? "Kjo kërkesë ishte dërguar tashmë." : "Kërkesa u dërgua."}
            </h2>
            <p>
              {saved.existing
                ? "Nuk u hap një kërkesë e dytë; vlen ajo që ke dërguar më parë, me të njëjtën referencë."
                : saved.withText
                  ? "Ekipi i privatësisë e ka marrë kërkesën bashkë me përshkrimin tënd."
                  : "Ekipi i privatësisë e ka marrë kërkesën."}{" "}
              {saved.dueAt
                ? `Përgjigjja pritet deri më ${formatDate(saved.dueAt)}.`
                : `Përgjigjja pritet brenda ${PRIVACY_ANSWER_DAYS} ditësh.`}{" "}
              Statusin, afatin dhe përgjigjen e ekipit i ndjek te «Kërkesat e mia».
            </p>
            <dl className="pt-facts">
              <div>
                <dt>Referenca</dt>
                <dd className="pt-reference">{saved.reference}</dd>
              </div>
            </dl>
            <div className="pt-actions">
              <button className="button" type="button" onClick={() => onDone(saved.reference)}>
                Shiko kërkesat e mia
              </button>
            </div>
          </div>
        ) : (
          <>
            <h2 id="pt-request-title" ref={heading} tabIndex={-1}>
              {form.title}
            </h2>
            <p className="pt-request-lead">{form.lead}</p>
            <form className="pt-form" onSubmit={submit} noValidate>
              <FormField
                label={form.label}
                id="privacy-request-details"
                required={required}
                optional={!required}
                error={detailsError}
                hint={`${formatNumber(details.length)} nga ${formatNumber(DETAILS_MAX)} shenja. Përdor vetëm të dhëna testimi; mos shkruaj fjalëkalime ose numra dokumentesh.`}
              >
                {(control) => (
                  <textarea
                    {...control}
                    ref={textarea}
                    rows={7}
                    maxLength={DETAILS_MAX}
                    value={details}
                    placeholder={form.placeholder}
                    onChange={(event) => {
                      setDetails(event.target.value);
                      onChange?.(event.target.value);
                      if (detailsError) setDetailsError("");
                    }}
                  />
                )}
              </FormField>
              {type === "withdrawal" && (
                <div className="pt-consent" data-invalid={consentError ? "" : undefined}>
                  <label className="pt-option">
                    <input
                      ref={consent}
                      type="checkbox"
                      checked={understood}
                      aria-invalid={consentError ? true : undefined}
                      aria-describedby={consentError ? "privacy-request-consent-error" : undefined}
                      onChange={(event) => {
                        setUnderstood(event.target.checked);
                        if (consentError) setConsentError("");
                      }}
                    />
                    <span>
                      E kuptoj që kjo kërkesë nis tërheqjen time nga anëtarësimi.
                      <small>Mund ta ndalësh duke i shkruar ekipit para se të marrësh përgjigje.</small>
                    </span>
                  </label>
                  {consentError && (
                    <p className="form-field-error" id="privacy-request-consent-error">
                      {consentError}
                    </p>
                  )}
                </div>
              )}
              {formProblem && (
                <ProblemNote
                  problem={formProblem}
                  module="requests"
                  kept="Teksti yt mbetet i ruajtur në këtë skedë dhe të pret këtu pasi të kyçesh."
                />
              )}
              <div className="pt-form-actions">
                <button className="pt-btn" type="button" onClick={onBack} disabled={busy}>
                  Anulo
                </button>
                <button className="button" type="submit" aria-disabled={busy}>
                  {busy ? "Duke dërguar…" : form.send}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
      <aside className="pt-aside" aria-labelledby="pt-request-guide-title">
        <span className="pt-eyebrow">Çfarë ndodh më pas</span>
        <h3 id="pt-request-guide-title">Çdo kërkesë e shqyrton një person.</h3>
        <ul>
          <li>Merr një referencë që ruhet në llogarinë tënde.</li>
          <li>Ekipi i privatësisë përgjigjet brenda {PRIVACY_ANSWER_DAYS} ditësh.</li>
          <li>Statusin e ndjek në portal, pa e dërguar kërkesën sërish.</li>
        </ul>
        <p>Mjedis testimi: kjo nuk është procedurë zyrtare dhe përdor vetëm të dhëna fiktive.</p>
      </aside>
    </div>
  );
}
