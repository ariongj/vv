"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { FormErrorSummary, FormField } from "../components/FormField";
import { ConceptBar, ProvisionalMark } from "../components/SiteChrome";
import { CopyReference } from "../apliko/CopyReference";
import { memberNumberError, normalizeMemberNumber, registryEmailError } from "@/app/api/demo/rules";
import { formatDate } from "@/lib/format";

type ActivationRecord = {
  reference_number: string;
  member_number?: string;
  status: string;
  review_reason?: string | null;
  created_at: number;
};

/** Why this account is not offered the form, decided on the server or learned from a refusal. */
export type ActivationBlock = {
  kind: "member" | "application" | "suspended";
  reference?: string;
  message?: string;
};

type Refusal = { error?: string; field?: string; code?: string };
type Field = "memberNumber" | "email";

const FIELD_ID: Record<Field, string> = { memberNumber: "aktivizo-memberNumber", email: "aktivizo-email" };

/** The fictional registry pairs seeded into a fresh database, as README.md lists them. */
const TEST_PAIRS: ReadonlyArray<{ number: string; email: string; note?: string }> = [
  { number: "VV-QA-02481", email: "arta.berisha@demo.example.com" },
  { number: "VV-QA-01730", email: "besnik.rexha@demo.example.com" },
  { number: "VV-QA-00914", email: "lira.dervishi@demo.example.com", note: "anëtarësi e pezulluar" },
];

const LOAD_FAILED = "Lidhja me serverin dështoi ose shërbimi nuk u përgjigj si duhet.";
const SEND_FAILED =
  "Kërkesa nuk u dërgua: lidhja me serverin dështoi. Ajo që shkrove është ende këtu; provo përsëri.";
const UNREADABLE = "Shërbimi nuk u përgjigj si duhet. Provo përsëri pas pak.";
const SESSION_ENDED = "Seanca ka skaduar. Kyçu përsëri për të vazhduar.";
/** Refusals about the member record itself, which the person settles with the team through the portal. */
const PORTAL_CODES = new Set(["member_suspended", "member_inactive", "member_already_linked"]);
/** How long the button rests after the server reports too many attempts: what
    the server asks for when it says so, within these bounds. */
const REST_MS = 60_000;
const REST_MAX_MS = 10 * 60_000;

const BLOCKS: Record<ActivationBlock["kind"], { title: string; body: string; href: string }> = {
  member: {
    title: "Je tashmë anëtar.",
    body: "Kjo llogari është anëtare, ndaj nuk ka çfarë të aktivizohet. Qendrën, ngjarjet dhe votimet i gjen në portal.",
    href: "/portal",
  },
  application: {
    title: "Ke një aplikim në shqyrtim.",
    body: "Aktivizimi është për anëtarët ekzistues që nuk kanë ende llogari. Aplikimin tënd e ndjek në portal.",
    href: "/portal",
  },
  suspended: {
    title: "Anëtarësia jote është e pezulluar.",
    body: "Nga kjo llogari nuk mund të dërgohet kërkesë aktivizimi. Për rishqyrtim, dërgo një kërkesë te Privatësia në portal.",
    href: "/portal#privacy",
  },
};

const STATUS: Record<string, { name: string; title: string; body: string }> = {
  human_review: {
    name: "në verifikim",
    title: "Kërkesa është në verifikim.",
    body: "Numri dhe emaili u përputhën me regjistrin e testimit. Lidhjen e miraton një person i autorizuar; vendimin e sheh këtu dhe në portal.",
  },
  verified: {
    name: "e miratuar",
    title: "Anëtarësia u lidh me llogarinë.",
    body: "Kërkesa u miratua. Qendrën, ngjarjet dhe votimet i gjen në portal.",
  },
  rejected: {
    name: "e refuzuar",
    title: "Kërkesa nuk u miratua.",
    body: "Anëtarësia nuk u lidh me këtë llogari.",
  },
};

async function readJson<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

export function ActivationDemo({
  account,
  block: initialBlock,
  canApply = true,
  anotherNumber = false,
}: {
  account: { displayName: string; email: string };
  block: ActivationBlock | null;
  /** Asked from the portal after a refusal: a refused request opens on the form, as "Provo me një numër tjetër" does. */
  anotherNumber?: boolean;
  /** False when this account already had an application, so a new one would be refused. */
  canApply?: boolean;
}) {
  const [memberNo, setMemberNo] = useState("");
  const [email, setEmail] = useState("");
  const [block, setBlock] = useState(initialBlock);
  const [result, setResult] = useState<ActivationRecord | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Milliseconds the button still rests; zero when it is ready. */
  const [resting, setResting] = useState(0);
  const [loading, setLoading] = useState(!initialBlock);
  const [loadError, setLoadError] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<{ message: string; signIn?: boolean; portal?: boolean } | null>(
    null,
  );
  const [turn, setTurn] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const announce = useRef(false);

  const fetchActivation = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/demo?scope=activation", { signal, cache: "no-store" });
    const data = await readJson<{ activations?: ActivationRecord[]; error?: string }>(response);
    if (response.status === 401) throw new Error(SESSION_ENDED);
    if (!response.ok || !data) throw new Error(data?.error || LOAD_FAILED);
    return data.activations?.[0] ?? null;
  }, []);

  const showResult = useCallback((record: ActivationRecord | null) => {
    announce.current = true;
    setResult(record);
    setRetrying(false);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      showResult(await fetchActivation());
    } catch (caught) {
      setLoadError(caught instanceof TypeError || !(caught instanceof Error) ? LOAD_FAILED : caught.message);
    } finally {
      setLoading(false);
    }
  }, [fetchActivation, showResult]);

  useEffect(() => {
    if (initialBlock) return;
    const controller = new AbortController();
    void fetchActivation(controller.signal)
      .then((record) => {
        setResult(record);
        // Only a refusal opens on the form; a request still in verification is shown as it is.
        if (anotherNumber && record?.status === "rejected") setRetrying(true);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setLoadError(
          caught instanceof TypeError || !(caught instanceof Error) ? LOAD_FAILED : caught.message,
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [anotherNumber, fetchActivation, initialBlock]);

  /* A result or a refusal that replaces the form is a new screen: say its heading. */
  useEffect(() => {
    if (!announce.current) return;
    announce.current = false;
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [result, block]);

  /* A failed attempt, also a repeated one, moves focus to the first problem. */
  useEffect(() => {
    if (!turn) return;
    const first = (Object.keys(FIELD_ID) as Field[]).find((field) => errors[field]);
    const target = first ? document.getElementById(FIELD_ID[first]) : summaryRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center", behavior: "instant" });
    // Only a new attempt moves focus; typing in a field must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  useEffect(() => {
    if (!resting) return;
    const timer = window.setTimeout(() => setResting(0), resting);
    return () => window.clearTimeout(timer);
  }, [resting]);

  function fail(fieldErrors: Partial<Record<Field, string>>, message: typeof formError = null) {
    setErrors(fieldErrors);
    setFormError(message);
    setTurn((current) => current + 1);
  }

  function refuse(status: number, data: Refusal | null, retryAfterSeconds = 0) {
    if (status === 401) return fail({}, { message: SESSION_ENDED, signIn: true });
    if (!data || typeof data.error !== "string") return fail({}, { message: UNREADABLE });
    const message = data.error;
    if (data.code === "already_member" || data.code === "application_in_review") {
      announce.current = true;
      return setBlock({ kind: data.code === "already_member" ? "member" : "application", message });
    }
    if (data.code === "membership_suspended") {
      announce.current = true;
      return setBlock({ kind: "suspended", message });
    }
    // The account already waits for a decision: show that request instead of the form.
    if (data.code === "activation_pending") return void load();
    if (data.code === "claim_pending") return void showOwnRequestOr(message);
    if (data.code === "too_many_attempts")
      setResting(Math.min(REST_MAX_MS, Math.max(REST_MS, retryAfterSeconds * 1000)));
    if (data.field === "memberNumber" || data.field === "email") return fail({ [data.field]: message });
    // These refusals end with "write to Privacy in the portal": offer the way there.
    fail({}, { message, portal: PORTAL_CODES.has(data.code ?? "") });
  }

  /* A number that already has a request in verification: when the request is
     this account's own, show it; otherwise say what the server said. */
  async function showOwnRequestOr(message: string) {
    try {
      const record = await fetchActivation();
      if (record?.status === "human_review") return showResult(record);
    } catch {
      /* The refusal itself is still worth showing. */
    }
    fail({}, { message, portal: true });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || resting) return;
    const memberNumber = normalizeMemberNumber(memberNo);
    const registryEmail = email.trim().toLowerCase();
    const found: Partial<Record<Field, string>> = {};
    // An application reference, in either spelling, is named as such rather than refused as a bad number.
    const numberProblem = memberNumberError(memberNumber);
    if (numberProblem) found.memberNumber = numberProblem;
    const emailProblem = registryEmailError(registryEmail);
    if (emailProblem) found.email = emailProblem;
    if (numberProblem || emailProblem) return fail(found);

    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate_membership", memberNumber, email: registryEmail }),
      });
      const data = await readJson<Refusal & { reference?: string; status?: string }>(response);
      if (response.ok && data && typeof data.reference === "string")
        showResult({
          reference_number: data.reference,
          member_number: memberNumber,
          status: data.status || "human_review",
          created_at: Date.now(),
        });
      else refuse(response.status, data, Number(response.headers.get("Retry-After")) || 0);
    } catch {
      fail({}, { message: SEND_FAILED });
    } finally {
      setBusy(false);
    }
  }

  const blocked = block ? BLOCKS[block.kind] : null;
  const shownResult = retrying ? null : result;
  const status = shownResult ? (STATUS[shownResult.status] ?? STATUS.human_review) : null;
  const problems = [
    ...(Object.keys(FIELD_ID) as Field[])
      .filter((field) => errors[field])
      .map((field) => ({ fieldId: FIELD_ID[field], message: errors[field]! })),
    ...(formError ? [{ message: formError.message }] : []),
  ];

  return (
    <div className="apply-page">
      <a className="skip-to-content" href="#main-content">
        Kalo te përmbajtja
      </a>
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <a href="/">Mbyll</a>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className="apply-status" aria-busy={loading || busy}>
          <div className="apply-status-card">
            <p className="apply-status-kicker">Anëtar ekzistues</p>
            <h1 ref={headingRef} tabIndex={-1}>
              {blocked
                ? blocked.title
                : loading
                  ? [
                      <span className="needs-script" key="checking">
                        Duke kontrolluar kërkesat e tua…
                      </span>,
                      <noscript key="no-script">Aktivizimi ka nevojë për JavaScript.</noscript>,
                    ]
                  : loadError
                    ? "Kërkesat e tua nuk u ngarkuan."
                    : status
                      ? status.title
                      : "Lidhe anëtarësinë me llogarinë tënde."}
            </h1>

            {blocked ? (
              <>
                <p>{block?.message || blocked.body}</p>
                {block?.reference ? (
                  <CopyReference
                    reference={block.reference}
                    label={block.kind === "member" ? "Numri i anëtarit" : "Referenca e aplikimit"}
                  />
                ) : null}
                <div className="apply-status-actions">
                  <a className="button" href={blocked.href}>
                    Hap portalin <span aria-hidden="true">→</span>
                  </a>
                </div>
              </>
            ) : loading ? (
              <>
                <p className="activation-loading needs-script" role="status">
                  <span aria-hidden="true" />
                  Po kontrollohet nëse ke tashmë një kërkesë, që të mos krijohet një e dytë.
                </p>
                <noscript>
                  <p className="apply-noscript">
                    Kjo faqe kontrollon kërkesat e tua dhe dërgon formën me JavaScript. Aktivizoje në
                    shfletues dhe rifreskoje faqen, ose hap <a href="/portal">portalin</a>.
                  </p>
                </noscript>
              </>
            ) : loadError ? (
              <div className="apply-failure" role="alert">
                <strong>{loadError}</strong>
                <p>Forma hapet vetëm pasi të kontrollohen kërkesat e tua, që të mos krijohet një e dytë.</p>
                <div>
                  {loadError === SESSION_ENDED ? (
                    <a className="button" href="/login?mode=login&return_to=%2Faktivizo">
                      Kyçu përsëri <span aria-hidden="true">→</span>
                    </a>
                  ) : (
                    <button type="button" className="button" onClick={() => void load()}>
                      Provo përsëri
                    </button>
                  )}
                </div>
              </div>
            ) : shownResult && status ? (
              <>
                <p>
                  {shownResult.status === "rejected" ? shownResult.review_reason || status.body : status.body}
                </p>
                <dl className="apply-facts">
                  <div>
                    <dt>Statusi</dt>
                    <dd>{status.name}</dd>
                  </div>
                  {shownResult.member_number ? (
                    <div>
                      <dt>Numri i anëtarit</dt>
                      <dd>{shownResult.member_number}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Dërguar më</dt>
                    <dd>{formatDate(shownResult.created_at)}</dd>
                  </div>
                </dl>
                <CopyReference
                  reference={shownResult.reference_number}
                  label="Referenca e kërkesës"
                  hint="Përmende kur i shkruan ekipit të anëtarësimit."
                />
                <div className="apply-status-actions">
                  <a className="button" href="/portal">
                    Hap portalin <span aria-hidden="true">→</span>
                  </a>
                  {shownResult.status === "rejected" && (
                    <button
                      className="apply-back"
                      type="button"
                      onClick={() => {
                        announce.current = true;
                        setRetrying(true);
                      }}
                    >
                      Provo me një numër tjetër
                    </button>
                  )}
                </div>
              </>
            ) : (
              <form onSubmit={submit} className="activation-fields" noValidate>
                <p className="apply-account-line">
                  Anëtarësia do të lidhet me llogarinë <strong>{account.displayName}</strong> ({account.email}
                  ).
                </p>
                <div className="apply-callout">
                  <p>
                    <strong>Mjedis publik QA.</strong> Përdor një nga çiftet fiktive të regjistrit të
                    testimit. Mos shkruaj të dhëna reale.
                  </p>
                  <ul className="activation-pairs" aria-label="Çiftet e testimit">
                    {TEST_PAIRS.map((pair) => (
                      <li key={pair.number}>
                        <code>{pair.number}</code>
                        <span>me</span>
                        <code>{pair.email}</code>
                        {pair.note ? <small>({pair.note})</small> : null}
                      </li>
                    ))}
                  </ul>
                </div>
                <div ref={summaryRef} tabIndex={-1}>
                  <FormErrorSummary key={turn} title="Kërkesa nuk u dërgua:" problems={problems} />
                  {formError?.signIn ? (
                    <a className="apply-quiet-link" href="/login?mode=login&return_to=%2Faktivizo">
                      Kyçu përsëri →
                    </a>
                  ) : formError?.portal ? (
                    <a className="apply-quiet-link" href="/portal#privacy">
                      Hap portalin →
                    </a>
                  ) : null}
                </div>
                <FormField
                  label="Numri i anëtarit"
                  required
                  id={FIELD_ID.memberNumber}
                  error={errors.memberNumber}
                  hint="Për shembull VV-QA-02481. Referenca e aplikimit, si APL-QA-AB12-CD34, nuk është numër anëtari."
                >
                  {(control) => (
                    <input
                      {...control}
                      name="memberNumber"
                      autoComplete="off"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      maxLength={32}
                      value={memberNo}
                      onChange={(event) => {
                        setMemberNo(event.target.value.toUpperCase());
                        setErrors((current) => ({ ...current, memberNumber: undefined }));
                      }}
                    />
                  )}
                </FormField>
                <FormField
                  label="Emaili yt në regjistrin e anëtarëve"
                  required
                  id={FIELD_ID.email}
                  error={errors.email}
                  hint="Emaili me të cilin je regjistruar si anëtar. Mund të jetë i ndryshëm nga emaili i kësaj llogarie."
                >
                  {(control) => (
                    <input
                      {...control}
                      type="email"
                      name="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="send"
                      maxLength={254}
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setErrors((current) => ({ ...current, email: undefined }));
                      }}
                    />
                  )}
                </FormField>
                <div className="activation-submit">
                  <button className="button" type="submit" disabled={busy || resting > 0}>
                    {busy ? "Duke dërguar…" : "Dërgo për verifikim"}
                    {busy ? null : <span aria-hidden="true">→</span>}
                  </button>
                  <p role="status">
                    {resting
                      ? "Pas shumë përpjekjeve butoni pushon për pak. Mesazhi më lart tregon kur mund të provosh përsëri."
                      : "Anëtarësia lidhet vetëm pasi një person i autorizuar ta miratojë kërkesën."}
                  </p>
                </div>
                {canApply ? (
                  <p className="activation-other">
                    Nuk je ende anëtar? <a href="/apliko">Apliko për anëtarësim</a>
                  </p>
                ) : null}
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
