"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Art } from "../components/Art";
import { FormErrorSummary } from "../components/FormField";
import { LogoutControl } from "../components/LogoutControl";
import { SafeLink as Link } from "../components/SafeLink";
import { ShellIcon } from "../components/ShellIcon";
import { ConceptBar, ProvisionalMark } from "../components/SiteChrome";
import { pointsForMunicipality } from "@/lib/organization";
import { ApplicationStatus } from "./ApplicationStatus";
import { ReviewStep } from "./ReviewStep";
import { STEP_ICONS } from "./step-icons";
import { CenterStep, ChannelsStep, ContributionStep, DeclarationsStep, PersonalStep } from "./WizardSteps";
import {
  DECLARATIONS_INDEX,
  MUNICIPALITIES,
  REVIEW_INDEX,
  STEPS,
  answersFromDraft,
  applicationPayload,
  draftAnswers,
  fieldId,
  firstIncompleteStep,
  hasAnswers,
  initialForm,
  locateServerField,
  namesFromDisplayName,
  stepIndexFromHash,
  stepIndexOf,
  stepProblems,
  type FieldKey,
  type FormState,
  type Problem,
  type StepId,
} from "./wizard-model";

const PREFILL_KEY = "vv-enrollment-prefill-v2";
const DRAFT_KEY = "vv-qa-application-draft-v2";

/** A tap that arrives this soon after a step appeared belongs to the step before it. */
const STEP_SETTLE_MS = 500;
const SUBMIT_TIMEOUT_MS = 20_000;

type Session = { userId: string; displayName: string; email: string };

type Failure = {
  kind: "network" | "unreadable" | "session" | "account" | "member" | "activation" | "refused";
  title: string;
  message: string;
};

type Refusal = { error?: string; field?: string; code?: string };

/** Changing an answer clears the messages that were about it. */
const CLEARS: Partial<Record<keyof FormState, FieldKey[]>> = {
  birthDay: ["birthDay", "birthMonth", "birthYear"],
  birthMonth: ["birthDay", "birthMonth", "birthYear"],
  birthYear: ["birthDay", "birthMonth", "birthYear"],
  municipality: ["municipality", "pointId"],
  channels: ["phone"],
  amount: ["amount", "custom"],
  cadence: ["amount", "custom"],
  custom: ["amount", "custom"],
};

const FAILURES: Record<"network" | "unreadable", Failure> = {
  network: {
    kind: "network",
    title: "Lidhja me serverin dështoi.",
    message:
      "Aplikimi nuk u dërgua. Përgjigjet e tua janë ende këtu: kontrollo lidhjen me internetin dhe provo përsëri.",
  },
  unreadable: {
    kind: "unreadable",
    title: "Shërbimi nuk u përgjigj si duhet.",
    message: "Aplikimi nuk u dërgua. Përgjigjet e tua janë ende këtu: provo përsëri pas pak.",
  },
};

export function ApplicationWizard({ session, signOutHref }: { session: Session; signOutHref: string }) {
  const [form, setForm] = useState<FormState>(initialForm);
  const [stepIndex, setStepIndex] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [returnToReview, setReturnToReview] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [attempt, setAttempt] = useState<{ field: FieldKey; turn: number } | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [savedNote, setSavedNote] = useState("");
  const [resumeNote, setResumeNote] = useState("");
  const [sending, setSending] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [result, setResult] = useState<{ reference: string; existing: boolean; status?: string } | null>(
    null,
  );

  const headingRef = useRef<HTMLHeadingElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const failureRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const stepShownAt = useRef(0);
  const sendingRef = useRef(false);
  const checkingSession = useRef(false);
  const shownStep = useRef(0);

  const step = STEPS[stepIndex];
  const isReview = stepIndex === REVIEW_INDEX;
  const draftKey = `${DRAFT_KEY}:${session.userId}`;
  const prefillKey = `${PREFILL_KEY}:${session.userId}`;
  const problems = Object.entries(errors) as Array<[FieldKey, string]>;

  /* Restore the answers this account typed in this tab, then the prefill of the home page. */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let answers: ReturnType<typeof answersFromDraft> = {};
      let resumeAt = 0;
      let reached = 0;
      let hadDraft = false;
      try {
        const storage = window.sessionStorage;
        // A draft never outlives a change of account in this tab.
        for (let index = storage.length - 1; index >= 0; index -= 1) {
          const key = storage.key(index);
          if (key?.startsWith(DRAFT_KEY) && key !== draftKey) storage.removeItem(key);
        }
        const draft = storage.getItem(draftKey);
        if (draft) {
          const saved = JSON.parse(draft) as { owner?: unknown; form?: unknown; step?: unknown };
          if (saved.owner === session.userId) {
            hadDraft = true;
            answers = answersFromDraft(saved.form);
            const savedIndex = typeof saved.step === "string" ? stepIndexOf(saved.step as StepId) : -1;
            // The confirmations are never stored, so a return never lands past them.
            resumeAt = Math.max(0, Math.min(savedIndex, DECLARATIONS_INDEX));
            reached = resumeAt;
          }
        }
        let stored = storage.getItem(prefillKey);
        const legacyPrefill = storage.getItem(PREFILL_KEY);
        if (!stored && legacyPrefill) {
          const legacy = JSON.parse(legacyPrefill) as { email?: unknown };
          if (
            typeof legacy.email === "string" &&
            legacy.email.trim().toLowerCase() === session.email.trim().toLowerCase()
          )
            stored = legacyPrefill;
        }
        storage.removeItem(PREFILL_KEY);
        storage.removeItem(prefillKey);
        if (stored) {
          const prefill = JSON.parse(stored) as Record<string, unknown>;
          if (!answers.firstName && typeof prefill.firstName === "string")
            answers.firstName = prefill.firstName.slice(0, 80);
          if (!answers.lastName && typeof prefill.lastName === "string")
            answers.lastName = prefill.lastName.slice(0, 80);
          if (!answers.phone && typeof prefill.phone === "string") answers.phone = prefill.phone.slice(0, 24);
          if (
            !draft &&
            typeof prefill.municipality === "string" &&
            MUNICIPALITIES.includes(prefill.municipality)
          ) {
            // The home page asked for the municipality; the Pika is still the person's own choice.
            answers.municipality = prefill.municipality;
            answers.pointId = "";
          }
        }
      } catch {
        try {
          window.sessionStorage.removeItem(PREFILL_KEY);
          window.sessionStorage.removeItem(prefillKey);
          window.sessionStorage.removeItem(draftKey);
        } catch {
          /* Browser storage is optional. */
        }
      }
      // The name of the account is a fair first guess for the name of the applicant,
      // and not something the person typed here.
      const guess = namesFromDisplayName(session.displayName);
      const resumed =
        hadDraft &&
        (resumeAt > 0 ||
          hasAnswers({
            ...answers,
            firstName: answers.firstName === guess.firstName ? "" : answers.firstName,
            lastName: answers.lastName === guess.lastName ? "" : answers.lastName,
          }));
      if (!answers.firstName && !answers.lastName) Object.assign(answers, guess);
      setForm((current) => ({ ...current, ...answers }));
      setStepIndex(resumeAt);
      setFurthest(reached);
      shownStep.current = resumeAt;
      if (resumed)
        setResumeNote(
          resumeAt > 0
            ? "Vazhdon aty ku e le: përgjigjet e tua u gjetën në këtë skedë."
            : "Përgjigjet e tua u gjetën në këtë skedë.",
        );
      try {
        window.history.replaceState(
          { ...(window.history.state ?? {}), applyStep: resumeAt },
          "",
          `#${STEPS[resumeAt].slug}`,
        );
      } catch {
        /* The address of a step is a convenience, not a requirement. */
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey, prefillKey, session.displayName, session.email, session.userId]);

  /* Keep the answers in this tab. The four confirmations are left out on purpose. */
  useEffect(() => {
    if (!hydrated || result) return;
    try {
      window.sessionStorage.setItem(
        draftKey,
        JSON.stringify({ owner: session.userId, form: draftAnswers(form), step: step.id }),
      );
    } catch {
      /* Session storage is optional. */
    }
  }, [draftKey, form, hydrated, result, session.userId, step.id]);

  /* The browser title names the step, so tabs and history say where the person is. */
  useEffect(() => {
    if (!hydrated || result) return;
    document.title = `${step.label} — Aplikimi — Platforma e Anëtarësimit`;
  }, [hydrated, result, step.label]);

  /* A step that appears starts at its top, with focus on its heading. */
  useEffect(() => {
    stepShownAt.current = performance.now();
    if (shownStep.current === stepIndex) return;
    shownStep.current = stepIndex;
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  }, [stepIndex]);

  /* Every failed attempt, also a repeated one, brings the person to the first problem. */
  useEffect(() => {
    if (!attempt) return;
    const control = document.getElementById(fieldId(attempt.field));
    control?.focus({ preventScroll: true });
    control?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [attempt]);

  useEffect(() => {
    if (!failure) return;
    failureRef.current?.focus({ preventScroll: true });
    failureRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [failure]);

  /* The browser's back and forward buttons move between the steps already reached. */
  useEffect(() => {
    if (!hydrated || result) return;
    function onPopState() {
      const index = stepIndexFromHash(window.location.hash);
      if (index < 0 || sendingRef.current) return;
      const target = Math.min(index, furthest);
      if (target !== index)
        window.history.replaceState(
          { ...(window.history.state ?? {}), applyStep: target },
          "",
          `#${STEPS[target].slug}`,
        );
      setErrors({});
      setFailure(null);
      setSavedNote("");
      setReturnToReview(false);
      setStepIndex(target);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [furthest, hydrated, result]);

  /* After sending, the confirmation is a new page for the eyes and for a screen reader. */
  useEffect(() => {
    if (!result) return;
    document.title = "Aplikimi u dorëzua — Platforma e Anëtarësimit";
    // The address no longer names a step: there is none to go back to.
    try {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    } catch {
      /* The address is a convenience. */
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    resultHeadingRef.current?.focus({ preventScroll: true });
  }, [result]);

  const update = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) =>
      key === "municipality"
        ? {
            ...current,
            municipality: String(value),
            // A Pika of the old municipality does not belong to the new one; the person picks again.
            pointId: pointsForMunicipality(String(value)).some((point) => point.id === current.pointId)
              ? current.pointId
              : "",
          }
        : { ...current, [key]: value },
    );
    setErrors((current) => {
      const cleared = (CLEARS[key] ?? [key as FieldKey]).filter((field) => current[field]);
      if (!cleared.length) return current;
      const remaining = { ...current };
      for (const field of cleared) delete remaining[field];
      return remaining;
    });
    setFailure(null);
  }, []);

  function showStep(target: number, note = "") {
    setErrors({});
    setAttempt(null);
    setFailure(null);
    setResumeNote("");
    setSavedNote(note);
    setFurthest((current) => Math.max(current, target));
    if (target === stepIndex) return;
    setStepIndex(target);
    try {
      window.history.pushState(
        { ...(window.history.state ?? {}), applyStep: target },
        "",
        `#${STEPS[target].slug}`,
      );
    } catch {
      /* The address of a step is a convenience, not a requirement. */
    }
  }

  function showProblems(found: Problem[]) {
    setErrors(Object.fromEntries(found.map((problem) => [problem.field, problem.message])));
    setSavedNote("");
    setAttempt((current) => ({ field: found[0].field, turn: (current?.turn ?? 0) + 1 }));
  }

  const settled = () => performance.now() - stepShownAt.current > STEP_SETTLE_MS;

  /* Opens a step. Moving forward never skips a step that still has a problem.
     Once the review has been reached, a step opened from the list of steps leads
     back to the review, as the review's own "Ndrysho" does. */
  function open(target: number, note = "", fromList = false) {
    if (sendingRef.current) return;
    if (fromList && target < REVIEW_INDEX && furthest === REVIEW_INDEX) {
      setReturnToReview(true);
      showStep(target);
      return;
    }
    for (let index = stepIndex; index < target; index += 1) {
      const found = stepProblems(STEPS[index].id, form);
      if (!found.length) continue;
      if (index !== stepIndex) showStep(index);
      showProblems(found);
      return;
    }
    setReturnToReview(false);
    showStep(target, note);
  }

  function next() {
    if (!settled() || isReview) return;
    open(returnToReview ? REVIEW_INDEX : stepIndex + 1, step.saved);
  }

  function back() {
    if (!settled() || sendingRef.current || stepIndex === 0) return;
    setReturnToReview(false);
    showStep(stepIndex - 1);
  }

  function editFromReview(id: StepId) {
    if (!settled() || sendingRef.current) return;
    setReturnToReview(true);
    showStep(stepIndexOf(id));
  }

  /* Enter in a text field works like the "next" key of a phone keyboard: it
     moves to the following field, and from the last one it checks the step.
     It never sends the application. */
  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  });
  useEffect(() => {
    const formElement = formRef.current;
    if (!formElement) return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (event.key !== "Enter" || event.isComposing || !(target instanceof HTMLInputElement)) return;
      if (target.type === "checkbox" || target.type === "radio") return;
      event.preventDefault();
      const fields = Array.from(
        formElement!.querySelectorAll<HTMLInputElement>(
          "input:not([type=checkbox]):not([type=radio]):not([disabled])",
        ),
      );
      const position = fields.indexOf(target);
      if (position > -1 && position < fields.length - 1) fields[position + 1].focus();
      else nextRef.current();
    }
    formElement.addEventListener("keydown", onKeyDown);
    return () => formElement.removeEventListener("keydown", onKeyDown);
  }, [result]);

  /* The summary's links move focus to the field instead of changing the address. */
  useEffect(() => {
    const summary = summaryRef.current;
    if (!summary) return;
    function onClick(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      const id = link?.getAttribute("href")?.replace(/^#/, "");
      if (!id) return;
      event.preventDefault();
      const control = document.getElementById(id);
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    summary.addEventListener("click", onClick);
    return () => summary.removeEventListener("click", onClick);
  }, [result]);

  /**
   * Asks the server whose session this tab has now. Another tab may have signed out or signed in
   * as someone else; the person learns it before sending, and the warning goes once the right
   * account is back. Pressed by hand, a warning that still applies is brought back into view.
   */
  const checkSession = useCallback(
    async (pressed = false) => {
      if (checkingSession.current) return;
      checkingSession.current = true;
      if (pressed) setRechecking(true);
      try {
        const response = await fetch("/api/demo?scope=session", { cache: "no-store" });
        if (response.status === 401) return setFailure(sessionFailure(session.email));
        const current = response.ok ? ((await response.json()) as { userId?: unknown }) : null;
        if (typeof current?.userId !== "string") {
          // No answer to go by: the warning stays, and a press brings it back into view.
          if (pressed) setFailure(accountFailure(session.email));
          return;
        }
        if (current.userId !== session.userId) return setFailure(accountFailure(session.email));
        // Signed back in as the right account: the warning no longer applies.
        setFailure((shown) => (shown?.kind === "account" || shown?.kind === "session" ? null : shown));
        if (pressed) setSavedNote(`Je sërish ${session.email}. Mund ta dorëzosh aplikimin.`);
      } catch {
        // Offline for a moment; sending will say so if it is still the case.
        if (pressed) setFailure(accountFailure(session.email));
      } finally {
        checkingSession.current = false;
        if (pressed) setRechecking(false);
      }
    },
    [session.email, session.userId],
  );

  // Check when this tab comes back into view.
  useEffect(() => {
    if (result) return;
    function onReturn() {
      if (document.visibilityState === "visible") void checkSession();
    }
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [checkSession, result]);

  function refuse(status: number, data: Refusal | null) {
    if (!data || typeof data.error !== "string") {
      setFailure(status === 401 ? sessionFailure(session.email) : FAILURES.unreadable);
      return;
    }
    if (status === 401) return setFailure(sessionFailure(session.email));
    // The wizard only opens for a member, so a staff refusal means another tab signed in as the administrator.
    if (data.code === "account_mismatch" || data.code === "staff_account")
      return setFailure(accountFailure(session.email));
    if (data.code === "already_member")
      return setFailure({ kind: "member", title: "Kjo llogari është tashmë anëtare.", message: data.error });
    if (data.code === "activation_pending")
      return setFailure({
        kind: "activation",
        title: "Kjo llogari ka një kërkesë aktivizimi në verifikim.",
        message: data.error,
      });
    const located = locateServerField(data.field, form);
    if (located) {
      const found = [{ field: located.field, message: data.error }];
      if (located.index !== stepIndex) {
        setReturnToReview(true);
        showStep(located.index);
      }
      showProblems(found);
      return;
    }
    setFailure({ kind: "refused", title: "Aplikimi nuk u dërgua.", message: data.error });
  }

  /* Sending happens only here: from the review, by its own button, once. */
  async function submit() {
    if (!isReview || !settled() || sendingRef.current) return;
    const incomplete = firstIncompleteStep(form);
    if (incomplete) {
      setReturnToReview(incomplete.index !== DECLARATIONS_INDEX);
      showStep(incomplete.index);
      showProblems(incomplete.problems);
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setFailure(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(applicationPayload(form, session.email)),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as
        (Refusal & { reference?: string; existing?: boolean; status?: string }) | null;
      if (response.ok && data && typeof data.reference === "string") {
        try {
          window.sessionStorage.removeItem(draftKey);
        } catch {
          /* Session storage is optional. */
        }
        setResult({ reference: data.reference, existing: Boolean(data.existing), status: data.status });
        return;
      }
      refuse(response.status, data);
    } catch {
      setFailure(FAILURES.network);
    } finally {
      window.clearTimeout(timeout);
      sendingRef.current = false;
      setSending(false);
    }
  }

  if (result)
    return (
      <div className="apply-page">
        <a className="skip-to-content" href="#main-content">
          Kalo te përmbajtja
        </a>
        <ConceptBar />
        <header className="flow-header">
          <ProvisionalMark />
          <a href="/">Faqja kryesore</a>
        </header>
        <main id="main-content" tabIndex={-1}>
          <ApplicationStatus
            kind={result.existing ? "duplicate" : "submitted"}
            reference={result.reference}
            status={result.status}
            headingRef={resultHeadingRef}
          />
        </main>
      </div>
    );

  const signInHref = `/login?mode=login&return_to=${encodeURIComponent("/apliko")}&email=${encodeURIComponent(session.email)}`;
  // Signs the other account out in a new tab and asks for this one again; this tab keeps the answers.
  const switchBackHref = `/dil?return_to=${encodeURIComponent(signInHref)}`;

  return (
    <div className="apply-page" data-step={step.id}>
      <a className="skip-to-content" href="#main-content">
        Kalo te përmbajtja
      </a>
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <p className="apply-header-note">Përgjigjet ruhen në këtë skedë deri në dorëzim</p>
        <a href="/">Mbyll</a>
      </header>
      <main id="main-content" tabIndex={-1}>
        <div className="apply-progress" role="img" aria-label={`Përparimi i aplikimit: ${step.label}`}>
          {STEPS.map((item, index) => (
            <i key={item.id} data-state={index < stepIndex ? "done" : index === stepIndex ? "current" : ""}>
              <ShellIcon name={STEP_ICONS[item.id]} size={14} />
            </i>
          ))}
        </div>

        <div className="apply-layout">
          <aside className="apply-sidebar">
            <Art name="aplikimi" className="apply-sidebar-art" sizes="264px" />
            <nav aria-label="Hapat e aplikimit">
              <ol className="apply-steps">
                {STEPS.map((item, index) => {
                  const state =
                    index === stepIndex
                      ? "current"
                      : index < furthest
                        ? "done"
                        : index === furthest
                          ? "open"
                          : "upcoming";
                  return (
                    <li key={item.id} data-state={state}>
                      {state === "current" ? (
                        <span aria-current="step">
                          <i aria-hidden="true">
                            <ShellIcon name={STEP_ICONS[item.id]} size={16} />
                          </i>
                          {item.label}
                        </span>
                      ) : state === "upcoming" ? (
                        <span>
                          <i aria-hidden="true">
                            <ShellIcon name={STEP_ICONS[item.id]} size={16} />
                          </i>
                          {item.label}
                        </span>
                      ) : (
                        <button type="button" onClick={() => open(index, "", true)} disabled={sending}>
                          <i aria-hidden="true">
                            <ShellIcon name={STEP_ICONS[item.id]} size={16} />
                          </i>
                          {item.label}
                          {state === "done" ? <span className="sr-only"> (i plotësuar)</span> : null}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
            <div className="apply-account">
              <span>Po aplikon si</span>
              <strong>{session.displayName}</strong>
              <small>{session.email}</small>
              <LogoutControl href={signOutHref}>Nuk je ti? Ndërro llogarinë</LogoutControl>
            </div>
            <div className="apply-help">
              <strong>Je tashmë anëtar?</strong>
              <p>Me numrin e anëtarit e lidh llogarinë pa aplikim të ri.</p>
              <Link href="/aktivizo">Lidh anëtarësinë ekzistuese →</Link>
            </div>
          </aside>

          <form
            className="apply-form"
            ref={formRef}
            onSubmit={(event) => {
              // Reached only where a keyboard's action key submits without a key event.
              event.preventDefault();
              next();
            }}
            noValidate
            aria-labelledby="apliko-step-title"
            aria-busy={sending}
          >
            <div className="apply-step-head">
              <span className="apply-step-icon" aria-hidden="true">
                <ShellIcon name={STEP_ICONS[step.id]} size={26} />
              </span>
              <p className="apply-kicker">
                {savedNote ? null : "Aplikim për anëtarësim"}
                <span role="status" aria-live="polite">
                  {savedNote ? `✓ ${savedNote}` : ""}
                </span>
              </p>
              <h1 id="apliko-step-title" ref={headingRef} tabIndex={-1}>
                {step.label}
              </h1>
              <p>{step.description}</p>
            </div>

            <noscript>
              <p className="apply-noscript">
                <strong>Aplikimi ka nevojë për JavaScript.</strong> Hapat, kontrolli i fushave dhe dorëzimi
                punojnë vetëm me JavaScript. Aktivizoje në shfletues dhe rifreskoje faqen; asgjë nuk dërgohet
                pa e rishikuar ti.
              </p>
            </noscript>

            {resumeNote ? (
              <p className="apply-resume" role="status">
                {resumeNote} Deklaratat nuk ruhen kurrë në pajisje, ndaj i konfirmon para dorëzimit.
              </p>
            ) : null}

            {stepIndex === 0 ? (
              <p className="apply-account-line">
                Po aplikon si <strong>{session.displayName}</strong> ({session.email}).{" "}
                <LogoutControl href={signOutHref}>Ndërro llogarinë</LogoutControl>
                <br />
                Je tashmë anëtar? <Link href="/aktivizo">Lidh anëtarësinë ekzistuese</Link>
              </p>
            ) : null}

            <div ref={summaryRef}>
              {/* Remounted on every failed attempt, so a repeated mistake is announced again. */}
              <FormErrorSummary
                key={attempt?.turn ?? 0}
                title="Kontrollo fushat e shënuara:"
                problems={problems.map(([field, message]) => ({ fieldId: fieldId(field), message }))}
              />
            </div>

            {step.id === "personal" && <PersonalStep form={form} errors={errors} update={update} />}
            {step.id === "center" && <CenterStep form={form} errors={errors} update={update} />}
            {step.id === "channels" && <ChannelsStep form={form} errors={errors} update={update} />}
            {step.id === "contribution" && <ContributionStep form={form} errors={errors} update={update} />}
            {step.id === "declarations" && <DeclarationsStep form={form} errors={errors} update={update} />}
            {isReview && (
              <ReviewStep form={form} session={session} onEdit={editFromReview} disabled={sending} />
            )}

            {failure ? (
              <div className="apply-failure" role="alert" tabIndex={-1} ref={failureRef}>
                <strong>{failure.title}</strong>
                <p>{failure.message}</p>
                <div>
                  {
                    failure.kind === "session" ? (
                      <a className="button" href={signInHref}>
                        Kyçu përsëri <span aria-hidden="true">→</span>
                      </a>
                    ) : failure.kind === "member" ? (
                      <a className="button" href="/portal">
                        Hap portalin <span aria-hidden="true">→</span>
                      </a>
                    ) : failure.kind === "activation" ? (
                      <a className="button" href="/aktivizo">
                        Shiko kërkesën <span aria-hidden="true">→</span>
                      </a>
                    ) : failure.kind === "account" ? (
                      /* Sending again cannot work until this account is signed in again. That happens in
                       another tab, so these answers stay here; coming back clears the warning. */
                      <a className="button" href={switchBackHref} target="_blank" rel="noopener noreferrer">
                        Kyçu si {session.email} në një skedë tjetër <span aria-hidden="true">↗</span>
                      </a>
                    ) : null /* Sending again is the review's own button, which then reads "Dërgo përsëri". */
                  }
                  {failure.kind === "account" ? (
                    <button type="button" className="apply-back" onClick={() => window.location.reload()}>
                      Hidh përgjigjet dhe vazhdo me llogarinë e kyçur
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="apply-actions needs-script" data-review={isReview ? "" : undefined}>
              {stepIndex > 0 ? (
                <button type="button" className="apply-back" onClick={back} disabled={sending}>
                  <span aria-hidden="true">← </span>Kthehu
                </button>
              ) : null}
              {isReview && failure?.kind === "account" ? (
                /* Sending would only repeat the warning. Its own link is the way out; this quiet
                   button checks again once the person has signed back in as this account. */
                <button
                  type="button"
                  className="apply-back"
                  onClick={() => void checkSession(true)}
                  aria-disabled={rechecking}
                >
                  {rechecking ? "Duke kontrolluar…" : "Kontrollo përsëri llogarinë"}
                </button>
              ) : isReview ? (
                <button type="button" className="button" onClick={() => void submit()} disabled={sending}>
                  {sending
                    ? "Duke dërguar…"
                    : failure?.kind === "network" || failure?.kind === "unreadable"
                      ? "Dërgo përsëri"
                      : "Dorëzo aplikimin"}
                </button>
              ) : (
                <button type="button" className="button" onClick={next}>
                  {returnToReview ? "Kthehu te rishikimi" : "Vazhdo"} <span aria-hidden="true">→</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

function accountFailure(email: string): Failure {
  return {
    kind: "account",
    title: "Në këtë shfletues është kyçur një llogari tjetër.",
    message: `Aplikimi po plotësohet si ${email}, por seanca i përket tani një llogarie tjetër. Asgjë nuk u dërgua dhe përgjigjet e tua mbeten në këtë skedë, vetëm për ${email}. Kyçu përsëri si ${email} në një skedë tjetër dhe kthehu këtu: dorëzimi hapet sapo të kthehesh.`,
  };
}

function sessionFailure(email: string): Failure {
  return {
    kind: "session",
    title: "Seanca ka skaduar.",
    message: `Aplikimi nuk u dërgua. Kyçu përsëri si ${email}: përgjigjet e tua ruhen në këtë skedë dhe vazhdon te deklaratat, që konfirmohen edhe një herë para dorëzimit.`,
  };
}
