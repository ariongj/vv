"use client";

import { FormEvent, KeyboardEvent, MouseEvent, useEffect, useRef, useState } from "react";
import { Art, type ArtName } from "../components/Art";
import { FormErrorSummary, FormField, type FormProblem } from "../components/FormField";
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PREFILL_KEY,
  displayNameError,
  emailError,
  newPasswordError,
  requestAccount,
  transferEnrollmentPrefill,
} from "../components/accountAccess";
import { PasswordRules } from "../components/PasswordRules";
import {
  LOGIN_TITLES,
  destinationName,
  isAdministrationPath,
  sectionHash,
  withSection,
} from "../login/destination";
import type { AddressedProblem } from "../login/addressed-problem";

type AccessMode = "login" | "register" | "admin";
type FieldName = "displayName" | "email" | "password";

const TABS: Array<{ id: AccessMode; label: string }> = [
  { id: "login", label: "Hyr si anëtar" },
  { id: "register", label: "Krijo llogari" },
  { id: "admin", label: "Administrata" },
];

const COPY: Record<
  AccessMode,
  { kicker: string; title: string; lead: string; heading: string; help: string; action: string }
> = {
  login: {
    kicker: "LLOGARIA JOTE",
    title: "Rikthehu aty ku e le.",
    lead: "Hyr për të vazhduar aplikimin ose për të hapur portalin. Nëse je këtu për herë të parë, zgjidh “Krijo llogari”.",
    heading: "Hyr me llogarinë tënde.",
    help: "Përdor emailin dhe fjalëkalimin me të cilët e krijove llogarinë.",
    action: "Hyr në llogari",
  },
  register: {
    kicker: "LLOGARI E RE",
    title: "Fillo me një llogari.",
    lead: "Me llogarinë plotëson aplikimin dhe kthehesh për të parë përgjigjen. Krijimi i llogarisë nuk e dorëzon aplikimin.",
    heading: "Krijo llogarinë tënde.",
    help: "Këtu mjafton emri, një adresë testimi dhe një fjalëkalim. Aplikimi hapet menjëherë pas kësaj dhe aty plotëson pjesën tjetër.",
    action: "Krijo llogarinë dhe vazhdo",
  },
  admin: {
    kicker: "QASJE E AUTORIZUAR",
    title: "Hyrja e ekipit administrues.",
    lead: "Vetëm për llogaritë që i ka caktuar serveri. Llogaria e anëtarit nuk e hap administratën; anëtarët hyjnë te skeda “Hyr si anëtar”.",
    heading: "Hyr në administratë.",
    help: "Përdor llogarinë që të ka caktuar administratori i platformës.",
    action: "Hyr në administratë",
  },
};

const FIELD_IDS: Record<FieldName, string> = {
  displayName: "signin-name",
  email: "signin-email",
  password: "signin-password",
};

type Failure = {
  title: string;
  message: string;
  offerSignIn?: boolean;
  retry?: boolean;
  /** The field the message belongs to, when a form sent without script was refused for one answer. */
  field?: FieldName;
};

/** The field of this form a refusal names, if it names one of them. */
function formField(field: AddressedProblem["field"]): FieldName | undefined {
  return field === "displayName" || field === "email" || field === "password" ? field : undefined;
}

/** The picture beside the card on a wide screen: someone applying, someone reading the portal, a team at work. */
const LOGIN_ART: Record<AccessMode, ArtName> = {
  register: "aplikimi",
  login: "njoftimet",
  admin: "punetoria",
};

/** What the server is sent as the page to return to: a member never lands on the administration. */
function sentReturnTo(mode: AccessMode, returnTo: string) {
  return mode !== "admin" && /^\/admin(?:[/?#]|$)/u.test(returnTo) ? "/login" : returnTo;
}

/**
 * Where signing in on a tab really leads, in words, or null when the page the
 * visitor came from does not apply to that tab: the administration always
 * opens for an administrator, and a member is never sent there.
 */
function tabDestination(mode: AccessMode, returnTo: string): string | null {
  if (mode === "register") return null;
  const administration = isAdministrationPath(returnTo);
  if (mode === "admin") return administration ? "Administrata" : null;
  return administration ? null : destinationName(returnTo);
}

/** The address of a tab, so the tabs also work as plain links when script is off. */
function tabHref(mode: AccessMode, returnTo: string, hasReturnTo: boolean) {
  const query = new URLSearchParams({ mode });
  if (hasReturnTo) query.set("return_to", returnTo);
  return `/login?${query}`;
}

export function HostingerLoginForm({
  returnTo,
  initialMode = "login",
  initialEmail = "",
  initialProblem = null,
  hasReturnTo = false,
}: {
  returnTo: string;
  initialMode?: AccessMode;
  initialEmail?: string;
  initialProblem?: AddressedProblem | null;
  /** True when a page sent the visitor here; the card then says where sign-in continues. */
  hasReturnTo?: boolean;
}) {
  const [mode, setMode] = useState<AccessMode>(initialMode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // A refusal of a form sent without script marks the field it names, as the checks on this page do.
  const addressedField = formField(initialProblem?.field);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>(
    addressedField && initialProblem?.fieldMessage ? { [addressedField]: initialProblem.fieldMessage } : {},
  );
  const [failure, setFailure] = useState<Failure | null>(
    initialProblem
      ? {
          title: initialProblem.title,
          message: initialProblem.message,
          offerSignIn: initialProblem.offerSignIn,
          field: addressedField,
        }
      : null,
  );
  const [pending, setPending] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  /**
   * The page to return to, with its #section. Links put the section inside
   * return_to; only a server redirect leaves it on this page's address, and it
   * is folded into return_to once, so everything below reads one value.
   */
  const [returnPath, setReturnPath] = useState(returnTo);
  const summaryRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const copy = COPY[mode];
  const destination = hasReturnTo ? tabDestination(mode, returnPath) : null;

  useEffect(() => {
    if (!hasReturnTo) return;
    const timer = window.setTimeout(() => {
      const hash = sectionHash(window.location.hash);
      // A fragment that names something on this page (the skip link's target) is not the visitor's section.
      if (!hash || document.getElementById(hash.slice(1))) return;
      const folded = withSection(returnTo, hash);
      if (folded === returnTo) return;
      setReturnPath(folded);
      // /login?return_to=/portal#privacy becomes /login?return_to=%2Fportal%23privacy, so a reload keeps it too.
      const url = new URL(window.location.href);
      url.searchParams.set("return_to", folded);
      url.hash = "";
      window.history.replaceState(window.history.state, "", url);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hasReturnTo, returnTo]);

  // Answers given on the landing page before sign-in are offered again here.
  useEffect(() => {
    if (initialEmail) return;
    const timer = window.setTimeout(() => {
      try {
        const saved = window.sessionStorage.getItem(PREFILL_KEY);
        if (!saved) return;
        const parsed = JSON.parse(saved) as { email?: unknown; firstName?: unknown; lastName?: unknown };
        if (typeof parsed.email === "string") setEmail(parsed.email.slice(0, EMAIL_MAX_LENGTH));
        const name = [parsed.firstName, parsed.lastName]
          .filter((value): value is string => typeof value === "string")
          .join(" ")
          .trim();
        if (name) setDisplayName(name.slice(0, NAME_MAX_LENGTH));
      } catch {
        /* Browser storage is optional. */
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialEmail]);

  // The browser title names the open tab.
  useEffect(() => {
    document.title = LOGIN_TITLES[mode];
  }, [mode]);

  // A failure that belongs to no single field is announced and receives focus.
  useEffect(() => {
    if (failure) summaryRef.current?.focus();
  }, [failure]);

  function changeMode(nextMode: AccessMode, focusAfter?: string) {
    if (nextMode !== mode) {
      setMode(nextMode);
      setPassword("");
      setShowPassword(false);
      setErrors({});
      setFailure(null);
      setRecoveryOpen(false);
      // The address names the open tab, so a reload or a shared link returns to it. The refusal
      // it may carry belonged to the tab left behind, so it is not shown again on a reload.
      const url = new URL(window.location.href);
      url.searchParams.set("mode", nextMode);
      for (const name of ["problem", "field", "wait"]) url.searchParams.delete(name);
      window.history.replaceState(window.history.state, "", url);
    }
    // Focus follows the person to where they continue, once the new tab is drawn.
    if (focusAfter) window.setTimeout(() => document.getElementById(focusAfter)?.focus(), 0);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
    const current = TABS.findIndex((tab) => tab.id === mode);
    const next =
      event.key === "ArrowRight"
        ? (current + 1) % TABS.length
        : event.key === "ArrowLeft"
          ? (current - 1 + TABS.length) % TABS.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? TABS.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    changeMode(TABS[next].id, `access-tab-${TABS[next].id}`);
  }

  /** The tabs and the recovery's way to registration are links; with script they switch in place. */
  function followTab(event: MouseEvent<HTMLAnchorElement>, nextMode: AccessMode, focusAfter?: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    changeMode(nextMode, focusAfter);
  }

  function update(field: FieldName, value: string) {
    if (field === "displayName") setDisplayName(value);
    if (field === "email") setEmail(value);
    if (field === "password") setPassword(value);
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function validate() {
    const found: Partial<Record<FieldName, string>> = {};
    if (mode === "register") {
      const nameProblem = displayNameError(displayName);
      if (nameProblem) found.displayName = nameProblem;
    }
    const emailProblem = emailError(email, mode !== "admin");
    if (emailProblem) found.email = emailProblem;
    if (mode === "register") {
      const passwordProblem = newPasswordError(password);
      if (passwordProblem) found.password = passwordProblem;
    } else if (!password) {
      found.password = "Shkruaj fjalëkalimin.";
    }
    return found;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFailure(null);
    const found = validate();
    setErrors(found);
    const firstInvalid = (["displayName", "email", "password"] as const).find((field) => found[field]);
    if (firstInvalid) {
      document.getElementById(FIELD_IDS[firstInvalid])?.focus();
      return;
    }

    setPending(true);
    const cleanEmail = email.trim().toLowerCase();
    const result = await requestAccount({
      action: mode === "register" ? "register" : "login",
      mode: mode === "admin" ? "admin" : "member",
      displayName: displayName.trim(),
      email: cleanEmail,
      password,
      // A member never lands on the administration, whatever link brought them here.
      returnTo: sentReturnTo(mode, returnPath),
    });
    if (result.ok) {
      transferEnrollmentPrefill(mode !== "admin" ? result.userId : undefined, cleanEmail);
      // The server answers with the page and its section, from the return path it was sent.
      window.location.assign(result.redirectTo);
      return;
    }
    setPending(false);
    if (mode === "register" && result.status === 409) {
      setErrors({ email: "Me këtë adresë ekziston tashmë një llogari." });
      setFailure({
        title: "Kjo llogari ekziston.",
        message: "Hyr me fjalëkalimin që zgjodhe kur e krijove, ose përdor një adresë tjetër testimi.",
        offerSignIn: true,
      });
      return;
    }
    setFailure({
      title:
        result.kind === "rejected"
          ? mode === "register"
            ? "Llogaria nuk u krijua."
            : "Hyrja nuk u krye."
          : "Nuk u lidhëm me serverin.",
      message: result.message,
      retry: result.kind !== "rejected",
    });
  }

  const problems: FormProblem[] = failure
    ? [
        {
          // A message with its own action is not wrapped in a link to the field as well.
          fieldId: failure.field && !failure.offerSignIn ? FIELD_IDS[failure.field] : undefined,
          message: (
            <>
              {failure.message}
              {failure.offerSignIn && (
                // A link, so it also opens the sign-in tab without script. A refusal that came
                // through the address has no email to carry, so it does not promise one.
                <a
                  className="access-inline-action"
                  href={tabHref("login", returnPath, hasReturnTo)}
                  onClick={(event) => followTab(event, "login", FIELD_IDS.password)}
                >
                  {email ? "Hyr me këtë email" : "Hyr në llogari"}
                </a>
              )}
              {failure.retry && (
                <button
                  type="button"
                  className="access-inline-action"
                  onClick={() => formRef.current?.requestSubmit()}
                >
                  Provo përsëri
                </button>
              )}
            </>
          ),
        },
      ]
    : [];

  return (
    <section className="login-experience">
      <div className="login-intro">
        <span className="section-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
        <p>{copy.lead}</p>
      </div>
      <div className="vs-frame vs-frame-left login-art">
        <Art name={LOGIN_ART[mode]} sizes="(max-width: 1200px) 44vw, 560px" />
      </div>
      <section className="account-access-card" aria-label="Hyrja dhe krijimi i llogarisë">
        <div className="access-tabs" role="tablist" aria-label="Lloji i qasjes">
          {TABS.map((tab) => (
            <a
              key={tab.id}
              href={tabHref(tab.id, returnPath, hasReturnTo)}
              role="tab"
              id={`access-tab-${tab.id}`}
              aria-selected={mode === tab.id}
              aria-controls="access-panel"
              tabIndex={mode === tab.id ? 0 : -1}
              onClick={(event) => followTab(event, tab.id)}
              onKeyDown={onTabKeyDown}
            >
              {tab.label}
            </a>
          ))}
        </div>
        <div id="access-panel" role="tabpanel" aria-labelledby={`access-tab-${mode}`}>
          <form
            ref={formRef}
            className="hostinger-auth-form"
            onSubmit={submit}
            noValidate
            aria-busy={pending}
            method="post"
            action="/api/hostinger-auth"
          >
            {/* Read only when script is off: the form is then sent as it is and the server answers with a redirect. */}
            <input type="hidden" name="action" value={mode === "register" ? "register" : "login"} />
            <input type="hidden" name="mode" value={mode === "admin" ? "admin" : "member"} />
            <input type="hidden" name="returnTo" value={sentReturnTo(mode, returnPath)} />
            <header>
              <h2>{copy.heading}</h2>
              <p>{copy.help}</p>
            </header>
            {destination && mode !== "register" && (
              <p className="access-destination">
                Kjo faqe hapet vetëm me llogari. Pas hyrjes vazhdon te: <strong>{destination}</strong>.
              </p>
            )}
            <FormErrorSummary
              title={failure?.title ?? ""}
              problems={problems}
              summaryRef={summaryRef}
              className="access-failure"
            />
            {mode === "register" && (
              <FormField
                id={FIELD_IDS.displayName}
                label="Emri dhe mbiemri"
                hint="Emër testimi, jo emri yt i vërtetë."
                error={errors.displayName}
                required
              >
                {(control) => (
                  <input
                    {...control}
                    name="displayName"
                    type="text"
                    autoComplete="name"
                    maxLength={NAME_MAX_LENGTH}
                    value={displayName}
                    onChange={(event) => update("displayName", event.target.value)}
                    placeholder="Emër Mbiemër"
                  />
                )}
              </FormField>
            )}
            <FormField
              id={FIELD_IDS.email}
              label={mode === "admin" ? "Emaili administrativ" : "Emaili i llogarisë"}
              hint={mode === "register" ? "Përdor një adresë testimi që mbaron me @example.com." : undefined}
              error={errors.email}
              required
            >
              {(control) => (
                <input
                  {...control}
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={EMAIL_MAX_LENGTH}
                  value={email}
                  onChange={(event) => update("email", event.target.value)}
                  placeholder={mode === "admin" ? "admin@…" : "emri@example.com"}
                />
              )}
            </FormField>
            <FormField
              id={FIELD_IDS.password}
              label="Fjalëkalimi"
              error={errors.password}
              required
              describedBy={mode === "register" ? "signin-password-rules" : undefined}
            >
              {(control) => (
                <div className="password-field">
                  <input
                    {...control}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    maxLength={PASSWORD_MAX_LENGTH}
                    value={password}
                    onChange={(event) => update("password", event.target.value)}
                  />
                  {/* The name says what a press does next, so it carries no pressed state as well.
                      Without script it could not work, so it is not shown. */}
                  <button
                    type="button"
                    className="needs-script"
                    aria-controls={FIELD_IDS.password}
                    aria-label={showPassword ? "Fshih fjalëkalimin" : "Shfaq fjalëkalimin"}
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? "Fshih" : "Shfaq"}
                  </button>
                </div>
              )}
            </FormField>
            {mode === "register" && <PasswordRules id="signin-password-rules" password={password} />}
            <button className="button" type="submit" aria-disabled={pending}>
              {pending ? (
                "Duke u verifikuar…"
              ) : (
                <>
                  {copy.action} <span aria-hidden="true">→</span>
                </>
              )}
            </button>
            {mode !== "register" && (
              <details
                className="access-recovery"
                open={recoveryOpen}
                onToggle={(event) => setRecoveryOpen(event.currentTarget.open)}
              >
                <summary>Ke harruar fjalëkalimin?</summary>
                <div id="access-recovery-panel">
                  {mode === "admin" ? (
                    <p>
                      Fjalëkalimi i administratës caktohet në server dhe nuk ndryshohet nga kjo faqe. Kërkoja
                      administratorit të platformës.
                    </p>
                  ) : (
                    <>
                      <p>
                        Në këtë fazë testimi platforma nuk dërgon email, prandaj fjalëkalimi nuk mund të
                        rivendoset. Çfarë mund të bësh:
                      </p>
                      <ul>
                        <li>
                          Nëse hyrja është bllokuar pas disa tentimeve, prit sa thotë mesazhi dhe provo me
                          fjalëkalimin e saktë.
                        </li>
                        <li>
                          Llogaritë këtu janë fiktive: krijo një llogari të re me një adresë tjetër
                          @example.com dhe vazhdo testimin.
                        </li>
                      </ul>
                      <a
                        className="access-inline-action"
                        href={tabHref("register", returnPath, hasReturnTo)}
                        onClick={(event) => followTab(event, "register", FIELD_IDS.displayName)}
                      >
                        Krijo një llogari të re
                      </a>
                      <p>
                        Rivendosja e fjalëkalimit duhet të ndërtohet dhe të miratohet para përdorimit zyrtar.
                      </p>
                    </>
                  )}
                </div>
              </details>
            )}
            <p className="hostinger-auth-help">
              Mjedis publik QA: përdor vetëm adresa testimi <strong>@example.com</strong>. Mos vendos të dhëna
              personale apo fjalëkalime që i përdor diku tjetër.
            </p>
          </form>
        </div>
      </section>
      <div className="login-assurances">
        <article>
          <strong>Fjalëkalim vetëm për këtë llogari</strong>
          <p>Zgjidh një fjalëkalim që nuk e përdor askund tjetër.</p>
        </article>
        <article>
          <strong>Mbrojtje nga tentimet</strong>
          <p>Pas disa hyrjeve të pasakta, hyrja bllokohet përkohësisht.</p>
        </article>
        <article>
          <strong>Hyrje e veçantë për stafin</strong>
          <p>Llogaria e anëtarit nuk mund ta hapë administratën.</p>
        </article>
      </div>
    </section>
  );
}
