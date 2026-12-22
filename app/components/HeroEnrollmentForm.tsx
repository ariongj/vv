"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { DEMO_CENTERS } from "@/lib/organization";
import { FormErrorSummary, FormField, type FormProblem } from "./FormField";
import { PasswordRules } from "./PasswordRules";
import type { AccountNextStep, PublicSession } from "./SiteChrome";
import type { AddressedProblem } from "../login/addressed-problem";
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PREFILL_KEY,
  emailError,
  namePartError,
  newPasswordError,
  requestAccount,
  transferEnrollmentPrefill,
} from "./accountAccess";

type FieldName = "firstName" | "lastName" | "email" | "password" | "municipality";
type Failure = {
  title: string;
  message: string;
  signInHref?: string;
  /** The words of that link: only a link whose sign-in page receives the email promises it. */
  signInLabel?: string;
  retry?: boolean;
  /** The field the message belongs to, when the card was sent without script and refused for one answer. */
  field?: FieldName;
};

/**
 * Sign-in for an address that already has an account. Nothing typed is ever put in an address
 * (history, logs, referrers): with script the email waits for the sign-in page in this tab's storage.
 */
const SIGN_IN_FOR_APPLICATION = "/login?mode=login&return_to=%2Fapliko";

/** The field of the card a refusal names, if it names one of them. */
function cardField(field: AddressedProblem["field"]): FieldName | undefined {
  return field === "firstName" || field === "lastName" || field === "email" || field === "password"
    ? field
    : undefined;
}

// Every field starts empty: the card never shows a person or a place the visitor did not choose.
const emptyValues: Record<FieldName, string> = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  municipality: "",
};
const FIELD_ORDER = Object.keys(emptyValues) as FieldName[];
const fieldId = (field: FieldName) => `hero-${field}`;
const municipalities = DEMO_CENTERS.map((center) => center.municipality);

/**
 * The account card of the landing page. Where accounts are kept by this
 * application it creates the account in one step and opens the application;
 * where sign-in is handled outside it, it hands the answers to that sign-in.
 * A person who is already signed in gets their way forward instead of a form.
 */
export function HeroEnrollmentForm({
  session = null,
  next = null,
  passwordAccounts = false,
  initialProblem = null,
  initialMunicipality = "",
}: {
  session?: PublicSession | null;
  /** Where the signed-in person goes next, worded for where their account stands. */
  next?: AccountNextStep | null;
  passwordAccounts?: boolean;
  /** The refusal of the card sent without script, which the server returns here with. */
  initialProblem?: AddressedProblem | null;
  /** The municipality of the Centre whose "Apliko" on /qendrat led here; the person may still change it. */
  initialMunicipality?: string;
}) {
  // The field a refusal names is marked as the checks of the card mark it; nothing typed is restored.
  const addressedField = cardField(initialProblem?.field);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>(
    addressedField && initialProblem?.fieldMessage ? { [addressedField]: initialProblem.fieldMessage } : {},
  );
  const [failure, setFailure] = useState<Failure | null>(
    initialProblem
      ? {
          title: initialProblem.title,
          message: initialProblem.message,
          signInHref: initialProblem.offerSignIn ? SIGN_IN_FOR_APPLICATION : undefined,
          signInLabel: "Hyr në llogari",
          field: addressedField,
        }
      : null,
  );
  const [pending, setPending] = useState(false);
  const [password, setPassword] = useState(emptyValues.password);
  const [showPassword, setShowPassword] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  // The fields belong to the browser, so what it restores after "back" is what
  // is on screen and what is sent. Only the rule list needs to hear about it.
  useEffect(() => {
    const sync = () => setPassword(passwordRef.current?.value ?? "");
    const timer = window.setTimeout(sync, 0);
    window.addEventListener("pageshow", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", sync);
    };
  }, []);

  useEffect(() => {
    if (failure) summaryRef.current?.focus();
  }, [failure]);

  if (session) {
    const firstName = session.displayName.trim().split(/\s+/u)[0] || session.displayName;
    const step: AccountNextStep = next ?? {
      href: session.admin ? "/admin" : "/portal",
      label: session.admin ? "Hap administratën" : "Hap portalin",
      title: "",
      body: "Je kyçur. Vazhdo aty ku e le.",
    };
    return (
      <div className="account-card account-card-signed" id="fillo">
        <p className="account-card-topline">
          <span>Llogaria jote</span>
          <span className="account-card-pill">Je kyçur</span>
        </p>
        <h2 id="account-card-title">Mirë se erdhe, {firstName}.</h2>
        <p>{step.body}</p>
        <div className="account-card-actions">
          <a className="button" href={step.href}>
            {step.label} <span aria-hidden="true">→</span>
          </a>
          {step.secondary ? (
            <a className="button button-outline" href={step.secondary.href}>
              {step.secondary.label}
            </a>
          ) : null}
        </div>
        <p className="account-card-foot">
          {session.displayName} · {session.email}
        </p>
      </div>
    );
  }

  function clearError(field: FieldName) {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFailure(null);

    // Read from the form itself: what the visitor sees selected is what is saved.
    const data = new FormData(event.currentTarget);
    const read = (field: FieldName) => String(data.get(field) ?? "");
    const values = {
      firstName: read("firstName").trim(),
      lastName: read("lastName").trim(),
      email: read("email").trim().toLowerCase(),
      password: read("password"),
      municipality: read("municipality"),
    };

    const found: Partial<Record<FieldName, string>> = {};
    const firstNameProblem = namePartError(values.firstName, "Emri");
    if (firstNameProblem) found.firstName = firstNameProblem;
    const lastNameProblem = namePartError(values.lastName, "Mbiemri");
    if (lastNameProblem) found.lastName = lastNameProblem;
    else if (`${values.firstName} ${values.lastName}`.length > NAME_MAX_LENGTH)
      found.lastName = `Emri dhe mbiemri së bashku mund të kenë më së shumti ${NAME_MAX_LENGTH} shenja.`;
    const emailProblem = emailError(values.email);
    if (emailProblem) found.email = emailProblem;
    if (passwordAccounts) {
      const passwordProblem = newPasswordError(values.password);
      if (passwordProblem) found.password = passwordProblem;
    }
    if (!municipalities.includes(values.municipality)) found.municipality = "Zgjidh komunën ku jeton.";
    setErrors(found);
    const firstInvalid = FIELD_ORDER.find((field) => found[field]);
    if (firstInvalid) {
      document.getElementById(fieldId(firstInvalid))?.focus();
      return;
    }

    const prefill = {
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      municipality: values.municipality,
      phone: "",
    };

    if (!passwordAccounts) {
      // Sign-in happens outside this application; the answers wait for the account that returns.
      try {
        window.sessionStorage.setItem(PREFILL_KEY, JSON.stringify(prefill));
      } catch {
        // The protected flow still opens without prefill if browser storage is unavailable.
      }
      window.location.assign("/login?mode=register&return_to=%2Fapliko");
      return;
    }

    setPending(true);
    const result = await requestAccount({
      action: "register",
      mode: "member",
      displayName: `${values.firstName} ${values.lastName}`,
      email: values.email,
      password: values.password,
      returnTo: "/apliko",
    });
    if (result.ok) {
      transferEnrollmentPrefill(result.userId, values.email, prefill);
      window.location.assign(result.redirectTo);
      return;
    }
    setPending(false);
    if (result.status === 409) {
      // The answers, the email among them, travel with the visitor to sign-in in this tab's
      // storage, so nothing is typed twice and nothing typed goes in the address.
      let handedOver = false;
      try {
        window.sessionStorage.setItem(PREFILL_KEY, JSON.stringify(prefill));
        handedOver = true;
      } catch {
        // Sign-in works without them.
      }
      setErrors({ email: "Me këtë adresë ekziston tashmë një llogari." });
      setFailure({
        title: "Kjo llogari ekziston.",
        message: "Hyr me fjalëkalimin që zgjodhe kur e krijove, ose përdor një adresë tjetër testimi.",
        signInHref: SIGN_IN_FOR_APPLICATION,
        signInLabel: handedOver ? "Hyr me këtë email" : "Hyr në llogari",
      });
      return;
    }
    setFailure({
      title: result.kind === "rejected" ? "Llogaria nuk u krijua." : "Nuk u lidhëm me serverin.",
      message: result.message,
      retry: result.kind !== "rejected",
    });
  }

  const problems: FormProblem[] = failure
    ? [
        {
          // A message with its own action is not wrapped in a link to the field as well.
          fieldId: failure.field && !failure.signInHref ? fieldId(failure.field) : undefined,
          message: (
            <>
              {failure.message}
              {failure.signInHref && (
                <a className="access-inline-action" href={failure.signInHref}>
                  {failure.signInLabel ?? "Hyr në llogari"}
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
    <form
      ref={formRef}
      className="account-card"
      id="fillo"
      onSubmit={submit}
      noValidate
      aria-busy={pending}
      aria-labelledby="account-card-title"
      method="post"
      action={passwordAccounts ? "/api/hostinger-auth" : "/login?mode=register&return_to=%2Fapliko"}
    >
      {/* Read only when script is off: the account is then created by a plain form post. */}
      {passwordAccounts && (
        <>
          <input type="hidden" name="action" value="register" />
          <input type="hidden" name="mode" value="member" />
          <input type="hidden" name="returnTo" value="/apliko" />
          {/* A refusal then returns here, to the card, instead of to the sign-in page. */}
          <input type="hidden" name="origin" value="card" />
        </>
      )}
      <p className="account-card-topline">
        <span>Fillo këtu</span>
        <span className="account-card-pill">Vetëm të dhëna fiktive</span>
      </p>
      <h2 id="account-card-title">{passwordAccounts ? "Krijo llogarinë" : "Fillo aplikimin"}</h2>
      <p>
        {passwordAccounts
          ? "Me llogarinë plotëson aplikimin dhe kthehesh për përgjigjen. Krijimi i llogarisë nuk e dorëzon aplikimin."
          : "Shkruaj të dhënat e para të testimit. I gjen në aplikim pasi të hysh; asgjë nuk dorëzohet pa e rishikuar ti."}
      </p>
      <FormErrorSummary
        title={failure?.title ?? ""}
        problems={problems}
        summaryRef={summaryRef}
        className="access-failure"
      />
      <div className="account-card-fields">
        <FormField id={fieldId("firstName")} label="Emri" error={errors.firstName} required>
          {(control) => (
            <input
              {...control}
              name="firstName"
              type="text"
              autoComplete="given-name"
              maxLength={NAME_MAX_LENGTH}
              defaultValue={emptyValues.firstName}
              onChange={() => clearError("firstName")}
            />
          )}
        </FormField>
        <FormField id={fieldId("lastName")} label="Mbiemri" error={errors.lastName} required>
          {(control) => (
            <input
              {...control}
              name="lastName"
              type="text"
              autoComplete="family-name"
              maxLength={NAME_MAX_LENGTH}
              defaultValue={emptyValues.lastName}
              onChange={() => clearError("lastName")}
            />
          )}
        </FormField>
        <FormField
          id={fieldId("email")}
          className="account-card-wide"
          label="Emaili i testimit"
          hint="Vetëm adresë @example.com, jo emaili yt i vërtetë."
          error={errors.email}
          required
        >
          {(control) => (
            <input
              {...control}
              name="email"
              type="email"
              inputMode="email"
              autoComplete={passwordAccounts ? "username" : "email"}
              autoCapitalize="none"
              spellCheck={false}
              maxLength={EMAIL_MAX_LENGTH}
              defaultValue={emptyValues.email}
              placeholder="emri@example.com"
              onChange={() => clearError("email")}
            />
          )}
        </FormField>
        {passwordAccounts && (
          <div className="account-card-wide account-card-password">
            <FormField
              id={fieldId("password")}
              label="Fjalëkalimi"
              error={errors.password}
              required
              describedBy="hero-password-rules"
            >
              {(control) => (
                <div className="password-field">
                  <input
                    {...control}
                    ref={passwordRef}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    maxLength={PASSWORD_MAX_LENGTH}
                    defaultValue={emptyValues.password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      clearError("password");
                    }}
                  />
                  {/* The name says what a press does next, so it carries no pressed state as well. */}
                  <button
                    type="button"
                    className="needs-script"
                    aria-controls={fieldId("password")}
                    aria-label={showPassword ? "Fshih fjalëkalimin" : "Shfaq fjalëkalimin"}
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? "Fshih" : "Shfaq"}
                  </button>
                </div>
              )}
            </FormField>
            <PasswordRules id="hero-password-rules" password={password} />
          </div>
        )}
        <FormField
          id={fieldId("municipality")}
          className="account-card-wide"
          label="Komuna"
          hint="Propozon Qendrën e aplikimit; mund ta ndryshosh aty."
          error={errors.municipality}
          required
        >
          {(control) => (
            <select
              {...control}
              name="municipality"
              defaultValue={
                municipalities.includes(initialMunicipality) ? initialMunicipality : emptyValues.municipality
              }
              onChange={() => clearError("municipality")}
            >
              <option value="">Zgjidh komunën</option>
              {municipalities.map((municipality) => (
                <option key={municipality}>{municipality}</option>
              ))}
            </select>
          )}
        </FormField>
      </div>
      <button className="button" type="submit" aria-disabled={pending}>
        {pending ? (
          "Duke krijuar llogarinë…"
        ) : (
          <>
            {passwordAccounts ? "Krijo llogarinë dhe vazhdo" : "Vazhdo te hyrja"}{" "}
            <span aria-hidden="true">→</span>
          </>
        )}
      </button>
      <p className="account-card-foot">
        Ke llogari? <a href="/login?return_to=/portal">Hyr në portal</a>
      </p>
    </form>
  );
}
