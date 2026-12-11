"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ConceptBar, ProvisionalMark } from "../components/SiteChrome";
import {
  DEMO_CENTERS,
  centerForMunicipality,
  organizationUnit,
  pointsForMunicipality,
} from "@/lib/organization";
import { birthDateError } from "@/lib/birth-date";

const stepDetails = [
  {
    label: "Llogaria",
    title: "Llogaria që mban aplikimin tënd",
    description: "Kontrollo llogarinë me të cilën ke hyrë. Aplikimi dhe përgjigjja lidhen me këtë profil.",
    note: "Identiteti",
    reward: "Llogaria u lidh me rrugëtimin tënd.",
  },
  {
    label: "Të dhënat",
    title: "Gjej vendin tënd në organizim",
    description: "Zgjidh komunën dhe pikën lokale ku dëshiron të angazhohesh.",
    note: "Qendra",
    reward: "Qendra dhe pika jote u përcaktuan.",
  },
  {
    label: "Deklarata",
    title: "Deklaratat para dorëzimit",
    description: "Lexo çfarë konfirmon dhe si përdoren të dhënat. Çdo deklaratë kërkon zgjedhjen tënde.",
    note: "Besimi",
    reward: "Tre zgjedhjet e privatësisë u konfirmuan.",
  },
  {
    label: "Komunikimi",
    title: "Si dëshiron të njoftohesh?",
    description: "Njoftimet e portalit mbeten këtu. Preferencat për kanalet e tjera i zgjedh veçmas.",
    note: "Lidhja",
    reward: "Preferencat u shtuan në aplikim.",
  },
  {
    label: "Kontributi",
    title: "Pjesëmarrja vlen njësoj për të gjithë",
    description: "Kontributi është plotësisht vullnetar dhe nuk ndryshon asnjë të drejtë.",
    note: "Barazia",
    reward: "Zgjedhja vullnetare u regjistrua.",
  },
  {
    label: "Rishikimi",
    title: "Kontrolli i fundit para dorëzimit",
    description:
      "Rishiko emrin, Qendrën, Pikën dhe zgjedhjet e tua. Mund të kthehesh për ndryshime para se ta dërgosh.",
    note: "Gati",
    reward: "Aplikimi është gati për dorëzim.",
  },
] as const;

const municipalities = DEMO_CENTERS.map((center) => center.municipality);

type FormState = {
  email: string;
  password: string;
  terms: boolean;
  firstName: string;
  lastName: string;
  birthDate: string;
  municipality: string;
  address: string;
  country: string;
  phone: string;
  language: string;
  center: string;
  pointId: string;
  personalNumber: string;
  declaration: boolean;
  politicalDataConsent: boolean;
  codeConsent: boolean;
  channels: Record<string, boolean>;
  contribution: number;
  cadence: "monthly" | "one_time";
  custom: string;
};

const initialForm: FormState = {
  email: "",
  password: "",
  terms: false,
  firstName: "",
  lastName: "",
  birthDate: "",
  municipality: "Prishtinë",
  address: "",
  country: "Kosovë",
  phone: "",
  language: "Shqip",
  center: "Qendra Prishtinë",
  pointId: "point-prishtina-dardani",
  personalNumber: "",
  declaration: false,
  politicalDataConsent: false,
  codeConsent: false,
  channels: { inapp: true, email: false, sms: false, phone: false, push: false },
  contribution: 0,
  cadence: "monthly",
  custom: "",
};

const PREFILL_KEY = "vv-enrollment-prefill-v2";
const DRAFT_KEY = "vv-qa-application-draft-v2";

function JourneyPreview({
  step,
  form,
  session,
}: {
  step: number;
  form: FormState;
  session: { displayName: string; email: string };
}) {
  const consentCount = [form.declaration, form.politicalDataConsent, form.codeConsent].filter(Boolean).length;
  const pointName = organizationUnit(form.pointId)?.name || "Pika jote";
  const contribution =
    form.contribution === 0
      ? "Pa kontribut"
      : form.contribution === -1
        ? `€${form.custom || "—"}`
        : `€${form.contribution}`;

  return (
    <aside
      className={`journey-preview journey-preview-${step + 1}`}
      aria-label={`Pamja e hapit: ${stepDetails[step].label}`}
    >
      <div className="journey-preview-top">
        <span>PO KRIJON PROFILIN TËND</span>
      </div>
      {step === 0 && (
        <div className="identity-art">
          <div className="identity-orbit" aria-hidden="true">
            <i />
            <i />
            <i />
            <b>V</b>
          </div>
          <div className="preview-copy">
            <span>IDENTITET I LIDHUR</span>
            <strong>{session.displayName}</strong>
            <small>{session.email}</small>
          </div>
        </div>
      )}
      {step === 1 && (
        <div className="member-card-art">
          <div className="member-card-mark">
            <b>V</b>
            <span>ANËTAR · QA</span>
          </div>
          <div className="member-card-name">
            <small>EMRI NË KARTË</small>
            <strong>
              {form.firstName || "Emri"} {form.lastName || "Mbiemri"}
            </strong>
          </div>
          <div className="member-card-place">
            <span>
              <small>QENDRA</small>
              <b>{form.municipality}</b>
            </span>
            <span>
              <small>PIKA</small>
              <b>{pointName}</b>
            </span>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="trust-art">
          <div className="trust-score">
            <strong className={consentCount === 3 ? "done" : ""} aria-hidden="true">
              ✓
            </strong>
            <small>ZGJEDHJE TË QARTA</small>
          </div>
          <ol aria-label="Deklaratat e konfirmuara">
            <li className={form.declaration ? "done" : ""}>
              <i>{form.declaration ? "✓" : ""}</i>
              <span>Deklarata</span>
            </li>
            <li className={form.politicalDataConsent ? "done" : ""}>
              <i>{form.politicalDataConsent ? "✓" : ""}</i>
              <span>Privatësia</span>
            </li>
            <li className={form.codeConsent ? "done" : ""}>
              <i>{form.codeConsent ? "✓" : ""}</i>
              <span>Kodi</span>
            </li>
          </ol>
        </div>
      )}
      {step === 3 && (
        <div className="signal-art">
          <div className="signal-core">
            <b>TI</b>
            <span>Lidhjet e tua</span>
          </div>
          <div className="signal-map" aria-hidden="true">
            <i className="signal-inapp">Portal</i>
            <i className={form.channels.email ? "active signal-email" : "signal-email"}>Email</i>
            <i className={form.channels.sms ? "active signal-sms" : "signal-sms"}>SMS</i>
            <i className={form.channels.phone ? "active signal-phone" : "signal-phone"}>Telefon</i>
            <i className={form.channels.push ? "active signal-push" : "signal-push"}>Push</i>
          </div>
          <p>
            Zgjedhjet ruhen si preferenca. Emaili, SMS-i dhe njoftimet jashtë portalit nuk dërgohen në këtë
            version QA.
          </p>
        </div>
      )}
      {step === 4 && (
        <div className="equality-art">
          <div className="equality-symbol">
            <span>=</span>
            <i />
          </div>
          <div>
            <span>TË DREJTA TË BARABARTA</span>
            <strong>{contribution}</strong>
            <small>
              {form.contribution === 0
                ? "Pjesëmarrja jote vazhdon e plotë"
                : form.cadence === "monthly"
                  ? "Zgjedhje mujore vullnetare"
                  : "Zgjedhje e njëhershme vullnetare"}
            </small>
          </div>
        </div>
      )}
      {step === 5 && (
        <div className="passport-art">
          <div className="passport-stamp">
            <b>✓</b>
            <span>GATI</span>
          </div>
          <div className="passport-copy">
            <span>RRUGËTIMI I APLIKIMIT</span>
            <strong>{form.firstName || session.displayName}</strong>
            <small>
              {form.municipality} · {pointName}
            </small>
          </div>
        </div>
      )}
      <div className="journey-preview-foot">
        <span>{stepDetails[step].note}</span>
        <i />
      </div>
    </aside>
  );
}

export function ApplicationWizard({
  session,
}: {
  session: { userId: string; displayName: string; email: string };
}) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(() => ({ ...initialForm, email: session.email, password: "" }));
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [showLegal, setShowLegal] = useState(false);
  const [milestone, setMilestone] = useState("");
  const [result, setResult] = useState<{ reference: string; existing: boolean; status?: string } | null>(
    null,
  );
  const [hydrated, setHydrated] = useState(false);
  const resumeStepRef = useRef(1);
  const previousStepRef = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) {
      errorRef.current?.focus();
      errorRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [error]);
  const progress = ((step + 1) / stepDetails.length) * 100;
  const selectedChannels = useMemo(
    () =>
      Object.entries(form.channels)
        .filter(([key, value]) => key !== "inapp" && value)
        .map(([key]) => key),
    [form.channels],
  );
  const draftKey = `${DRAFT_KEY}:${session.userId}`;
  const prefillKey = `${PREFILL_KEY}:${session.userId}`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const draft = window.sessionStorage.getItem(draftKey);
        window.sessionStorage.removeItem(DRAFT_KEY);
        if (draft) {
          const saved = JSON.parse(draft) as { owner?: unknown; form?: Partial<FormState>; step?: number };
          if (saved.owner === session.userId && saved.form)
            setForm((current) => ({
              ...current,
              ...saved.form,
              email: session.email,
              password: "",
              terms: false,
              declaration: false,
              politicalDataConsent: false,
              codeConsent: false,
            }));
          if (saved.owner === session.userId && Number.isInteger(saved.step))
            resumeStepRef.current = Math.max(1, Math.min(Number(saved.step), 2));
        }
        let stored = window.sessionStorage.getItem(prefillKey);
        const legacyPrefill = window.sessionStorage.getItem(PREFILL_KEY);
        if (!stored && legacyPrefill) {
          const legacy = JSON.parse(legacyPrefill) as { email?: unknown };
          if (
            typeof legacy.email === "string" &&
            legacy.email.trim().toLowerCase() === session.email.trim().toLowerCase()
          )
            stored = legacyPrefill;
        }
        window.sessionStorage.removeItem(PREFILL_KEY);
        window.sessionStorage.removeItem(prefillKey);
        if (stored) {
          const prefill = JSON.parse(stored) as Record<string, unknown>;
          const prefilledMunicipality =
            !draft &&
            typeof prefill.municipality === "string" &&
            municipalities.includes(prefill.municipality)
              ? prefill.municipality
              : null;
          setForm((current) => ({
            ...current,
            firstName:
              current.firstName ||
              (typeof prefill.firstName === "string" ? prefill.firstName.slice(0, 80) : ""),
            lastName:
              current.lastName || (typeof prefill.lastName === "string" ? prefill.lastName.slice(0, 80) : ""),
            municipality: prefilledMunicipality ?? current.municipality,
            center: prefilledMunicipality ? `Qendra ${prefilledMunicipality}` : current.center,
            pointId: prefilledMunicipality
              ? (pointsForMunicipality(prefilledMunicipality)[0]?.id ?? current.pointId)
              : current.pointId,
            phone: current.phone || (typeof prefill.phone === "string" ? prefill.phone.slice(0, 40) : ""),
          }));
        }
      } catch {
        try {
          window.sessionStorage.removeItem(PREFILL_KEY);
          window.sessionStorage.removeItem(prefillKey);
          window.sessionStorage.removeItem(draftKey);
        } catch {
          /* Browser storage is optional. */
        }
      } finally {
        setHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey, prefillKey, session.email, session.userId]);

  useEffect(() => {
    if (!hydrated || result) return;
    try {
      const safeDraft = {
        ...form,
        email: "",
        password: "",
        terms: false,
        declaration: false,
        politicalDataConsent: false,
        codeConsent: false,
      };
      window.sessionStorage.setItem(
        draftKey,
        JSON.stringify({ owner: session.userId, form: safeDraft, step }),
      );
    } catch {
      /* Session storage is optional. */
    }
  }, [draftKey, form, hydrated, result, session.userId, step]);

  useEffect(() => {
    if (previousStepRef.current !== step) {
      headingRef.current?.focus({ preventScroll: true });
      previousStepRef.current = step;
    }
  }, [step]);

  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => setMilestone(""), 5200);
    return () => window.clearTimeout(timer);
  }, [milestone]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) =>
      key === "municipality"
        ? {
            ...current,
            municipality: String(value),
            center: `Qendra ${String(value)}`,
            pointId: pointsForMunicipality(String(value))[0]?.id ?? "",
          }
        : { ...current, [key]: value },
    );
  }

  function goToStep(nextStep: number) {
    setError("");
    setMilestone("");
    setStep(Math.max(0, Math.min(nextStep, stepDetails.length - 1)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function next() {
    setError("");
    if (step === 0 && !form.terms) return setError("Konfirmo kushtet e mjedisit QA për të vazhduar.");
    if (
      step === 1 &&
      (form.firstName.trim().length < 2 ||
        form.lastName.trim().length < 2 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate) ||
        !form.municipality ||
        !form.pointId)
    )
      return setError("Plotëso emrin, mbiemrin, datëlindjen, komunën dhe pikën organizative.");
    if (step === 1 && birthDateError(form.birthDate)) return setError(birthDateError(form.birthDate)!);
    if (
      step === 1 &&
      form.personalNumber &&
      !/^(TEST|VV-QA|VV-DEMO)-[A-Z0-9-]{4,20}$/i.test(form.personalNumber.trim())
    )
      return setError("Identifikuesi QA duhet të fillojë me TEST- ose VV-QA-.");
    if (step === 2 && (!form.declaration || !form.politicalDataConsent || !form.codeConsent))
      return setError("Tre deklaratat janë të ndara dhe duhen konfirmuar veçmas.");
    if (
      step === 4 &&
      form.contribution === -1 &&
      (!Number.isFinite(Number(form.custom)) || Number(form.custom) < 1 || Number(form.custom) > 2000)
    )
      return setError("Shuma tjetër duhet të jetë ndërmjet €1 dhe €2,000.");
    const completedStep = step;
    const nextStep = step === 0 ? resumeStepRef.current : Math.min(step + 1, stepDetails.length - 1);
    setMilestone(stepDetails[completedStep].reward);
    setStep(nextStep);
    resumeStepRef.current = 1;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const contribution = form.contribution === -1 ? Number(form.custom || 0) : form.contribution;
      if (!form.terms || !form.declaration || !form.politicalDataConsent || !form.codeConsent)
        throw new Error("Konfirmo të gjitha deklaratat e domosdoshme.");
      if (!Number.isFinite(contribution) || contribution < 0 || contribution > 2000)
        throw new Error("Kontributi i zgjedhur është i pavlefshëm.");
      const selectedCenter = centerForMunicipality(form.municipality);
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_application",
          firstName: form.firstName,
          lastName: form.lastName,
          birthDate: form.birthDate,
          municipality: form.municipality,
          centerId: selectedCenter?.id,
          pointId: form.pointId,
          address: form.address,
          country: form.country,
          phone: form.phone,
          language: form.language,
          personalNumber: form.personalNumber,
          termsAccepted: form.terms,
          declarationAccepted: form.declaration,
          politicalDataConsent: form.politicalDataConsent,
          codeAccepted: form.codeConsent,
          channels: selectedChannels,
          contribution,
          cadence: form.cadence,
        }),
      });
      const data = (await response.json()) as {
        reference?: string;
        error?: string;
        existing?: boolean;
        status?: string;
      };
      if (!response.ok || !data.reference) throw new Error(data.error || "Aplikimi nuk u ruajt.");
      try {
        window.sessionStorage.removeItem(draftKey);
      } catch {
        /* Session storage is optional. */
      }
      setResult({ reference: data.reference, existing: Boolean(data.existing), status: data.status });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ndodhi një gabim.");
    } finally {
      setSending(false);
    }
  }

  if (result)
    return (
      <main className="flow-page">
        <ConceptBar />
        <header className="flow-header">
          <ProvisionalMark />
          <a href="/">Faqja kryesore</a>
        </header>
        <section className="success-layout">
          <div className="success-panel">
            <span className="success-mark" aria-hidden="true">
              ✓
            </span>
            <div className="section-kicker">APLIKIMI U RUAJT</div>
            <h1>
              {result.existing ? "Aplikimi yt është tashmë në proces." : "Aplikimi u dorëzua me sukses."}
            </h1>
            <p>
              {result.existing
                ? `Nuk u krijua dublikatë. Statusi aktual: ${result.status || "në shqyrtim"}.`
                : "Referenca jote është krijuar. Statusi dhe çdo kërkesë shtesë do të shfaqen në portal."}
            </p>
            <div className="reference-box">
              <span>REFERENCA E APLIKIMIT</span>
              <strong>{result.reference}</strong>
              <small>Ruaje këtë numër për komunikim me ekipin e anëtarësimit.</small>
            </div>
            <div className="success-actions">
              <a className="button" href="/portal">
                Vazhdo në portal →
              </a>
              <a className="text-link" href="/">
                Kthehu në faqen kryesore
              </a>
            </div>
          </div>
          <aside className="success-next">
            <span>ÇFARË NDODH TANI</span>
            <ol>
              <li>
                <div>
                  <strong>Kontrolli fillestar</strong>
                  <p>Aplikimi hyn në radhën e Qendrës së zgjedhur.</p>
                </div>
              </li>
              <li>
                <div>
                  <strong>Shqyrtim njerëzor</strong>
                  <p>Vendimi dhe arsyeja dokumentohen nga roli i autorizuar.</p>
                </div>
              </li>
              <li>
                <div>
                  <strong>Njoftim në portal</strong>
                  <p>Statusi i ri shfaqet në llogarinë tënde.</p>
                </div>
              </li>
            </ol>
            <small>Mjedis QA: të dhënat e testimit nuk përbëjnë kërkesë zyrtare anëtarësimi.</small>
          </aside>
        </section>
      </main>
    );

  return (
    <main className={`flow-page flow-step-${step + 1}`}>
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <div className="flow-security">
          <span aria-hidden="true">◇</span>
          <div>
            <strong>Seancë e mbrojtur</strong>
            <small>Ruajtje e vazhdueshme në mjedisin QA</small>
          </div>
        </div>
        <a href="/">Mbyll</a>
      </header>
      <div
        className="flow-progress-mobile"
        role="progressbar"
        aria-label="Përparimi i aplikimit"
        aria-valuemin={1}
        aria-valuemax={stepDetails.length}
        aria-valuenow={step + 1}
        aria-valuetext={stepDetails[step].label}
      >
        <div>
          <span>{stepDetails[step].note}</span>
          <strong>{stepDetails[step].label}</strong>
        </div>
        <ol aria-hidden="true">
          {stepDetails.map((item, index) => (
            <li key={item.label} className={index === step ? "active" : index < step ? "complete" : ""}>
              {index < step ? "✓" : ""}
            </li>
          ))}
        </ol>
      </div>
      <div className="flow-layout">
        <aside className="flow-sidebar">
          <div className="flow-sidebar-head">
            <div
              className="flow-ring"
              style={{
                background: `conic-gradient(var(--concept-red) ${progress}%, var(--line) ${progress}% 100%)`,
              }}
            >
              <i aria-hidden="true" />
            </div>
            <div>
              <span>RRUGËTIMI YT</span>
              <strong>{stepDetails[step].label}</strong>
            </div>
          </div>
          <ol>
            {stepDetails.map((item, index) => (
              <li key={item.label} className={index === step ? "active" : index < step ? "complete" : ""}>
                <button
                  type="button"
                  aria-current={index === step ? "step" : undefined}
                  onClick={() => index < step && goToStep(index)}
                  disabled={index > step}
                >
                  <span>{index < step ? "✓" : ""}</span>
                  <div>
                    <strong>{item.label}</strong>
                    <small>{item.note}</small>
                  </div>
                </button>
              </li>
            ))}
          </ol>
          <div className="flow-help">
            <span aria-hidden="true">?</span>
            <div>
              <strong>Ke nevojë për ndihmë?</strong>
              <p>Përdor vetëm të dhëna testimi në këtë version publik.</p>
              <a href="/portal#privacy">Kërkesat për të dhënat e tua</a>
            </div>
          </div>
        </aside>
        <form className="flow-content" onSubmit={submit}>
          {milestone && (
            <div className="milestone-reward" role="status" aria-live="polite">
              <span aria-hidden="true">✓</span>
              <div>
                <strong>Hapi u përfundua</strong>
                <p>{milestone}</p>
              </div>
              <i aria-hidden="true" />
            </div>
          )}
          <div className="flow-opening">
            <div className="flow-title">
              <div className="section-kicker">{stepDetails[step].note.toUpperCase()}</div>
              <h1 ref={headingRef} tabIndex={-1}>
                {stepDetails[step].title}
              </h1>
              <p>{stepDetails[step].description}</p>
              <div className="flow-title-progress">
                <div>
                  <i style={{ width: `${progress}%` }} />
                </div>
              </div>
            </div>
            <JourneyPreview step={step} form={form} session={session} />
          </div>

          {step === 0 && (
            <section className="form-section">
              <div className="section-label">
                <div>
                  <strong>Llogaria për këtë aplikim</strong>
                  <p>Me këtë llogari do të ndjekësh aplikimin dhe do të hysh në portal.</p>
                </div>
              </div>
              <div className="demo-notice">
                <strong>Mjedis publik për kontroll cilësie.</strong>
                <span>Mos vendos të dhëna personale reale. Ky aplikim nuk dërgohet si kërkesë zyrtare.</span>
              </div>
              <div className="signed-account">
                <span>LLOGARIA E LIDHUR</span>
                <strong>{session.displayName}</strong>
                <small>{session.email}</small>
                <p>Fjalëkalimi mbrohet me hash të kriposur dhe nuk ruhet në formë të lexueshme.</p>
              </div>
              <label className={`check-row ${form.terms ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={form.terms}
                  onChange={(event) => update("terms", event.target.checked)}
                />
                <span>
                  <strong>Pranoj kushtet e mjedisit QA</strong>
                  <small>Do të përdor vetëm të dhëna testimi dhe e kuptoj kufirin e këtij versioni.</small>
                </span>
                <b aria-hidden="true">{form.terms ? "GATI" : "KËRKOHET"}</b>
              </label>
              <div className="divider-label">
                <span>OSE</span>
              </div>
              <Link className="secondary-action" href="/aktivizo">
                Lidh një anëtarësi ekzistuese →
              </Link>
            </section>
          )}

          {step === 1 && (
            <section className="form-section two-column">
              <div className="section-label full-row">
                <div>
                  <strong>Ndërto kartën tënde</strong>
                  <p>Pamja lart përditësohet teksa plotëson të dhënat.</p>
                </div>
              </div>
              <label>
                Emri *
                <input value={form.firstName} onChange={(event) => update("firstName", event.target.value)} />
              </label>
              <label>
                Mbiemri *
                <input value={form.lastName} onChange={(event) => update("lastName", event.target.value)} />
              </label>
              <label>
                Data e lindjes *
                <input
                  type="date"
                  min="1900-01-01"
                  max={new Date().toISOString().slice(0, 10)}
                  aria-invalid={Boolean(form.birthDate && birthDateError(form.birthDate))}
                  aria-describedby="birth-date-note"
                  value={form.birthDate}
                  onInput={(event) => update("birthDate", event.currentTarget.value)}
                  onChange={(event) => update("birthDate", event.target.value)}
                />
                <small id="birth-date-note">
                  {form.birthDate
                    ? birthDateError(form.birthDate) || "Datëlindja është e vlefshme."
                    : "Shkruaj datëlindjen, jo një datë të ardhshme."}
                </small>
              </label>
              <label>
                Komuna / Qendra *
                <select
                  value={form.municipality}
                  onChange={(event) => update("municipality", event.target.value)}
                >
                  {municipalities.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label>
                Qendra lokale
                <input value={form.center} readOnly aria-describedby="center-derived-note" />
                <small id="center-derived-note">Përcaktohet automatikisht nga komuna.</small>
              </label>
              <label>
                Pika / lagjja *
                <select value={form.pointId} onChange={(event) => update("pointId", event.target.value)}>
                  {pointsForMunicipality(form.municipality).map((point) => (
                    <option value={point.id} key={point.id}>
                      {point.name}
                    </option>
                  ))}
                </select>
                <small>
                  Lista aktuale është për QA dhe zëvendësohet me regjistrin e autorizuar para lansimit.
                </small>
              </label>
              <label className="full-row">
                Adresa e testimit
                <input value={form.address} onChange={(event) => update("address", event.target.value)} />
              </label>
              <label>
                Shteti i banimit
                <select value={form.country} onChange={(event) => update("country", event.target.value)}>
                  <option>Kosovë</option>
                  <option>Gjermani</option>
                  <option>Zvicër</option>
                  <option>Tjetër</option>
                </select>
              </label>
              <label>
                Telefoni i testimit
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(event) => update("phone", event.target.value)}
                />
              </label>
              <label>
                Identifikues testues
                <input
                  value={form.personalNumber}
                  onChange={(event) => update("personalNumber", event.target.value)}
                />
                <small>Vetëm format TEST- ose VV-QA-. Ruhet i maskuar.</small>
              </label>
              <label>
                Gjuha e preferuar
                <select value={form.language} onChange={(event) => update("language", event.target.value)}>
                  <option>Shqip</option>
                  <option>Srpski</option>
                  <option>English</option>
                </select>
              </label>
              <div className="full-row field-note">
                <strong>Zgjedhja organizative është e qartë.</strong>
                <p>
                  Qendra lidhet me komunën; Pika përfaqëson lagjen ose vendbanimin. Emërtimet aktuale janë të
                  dhëna testimi dhe kërkojnë miratim para lansimit.
                </p>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="form-section consent-stack">
              <div className="section-label">
                <div>
                  <strong>Deklaratat për këtë aplikim</strong>
                  <p>Secila zgjedhje shënohet dhe mund të kontrollohet veçmas.</p>
                </div>
              </div>
              <div className="legal-summary">
                <div className="legal-summary-mark" aria-hidden="true">
                  §
                </div>
                <div>
                  <span>NJOFTIM QA · V2026.08</span>
                  <h2>Përdorimi i të dhënave në testim.</h2>
                  <p>
                    Anëtarësimi në parti zbulon bindje politike dhe përfshin kategori të veçantë të të
                    dhënave. Para lansimit, teksti duhet të miratohet nga juristët dhe zyrtari i privatësisë.
                  </p>
                  <button
                    type="button"
                    aria-expanded={showLegal}
                    onClick={() => setShowLegal((current) => !current)}
                  >
                    {showLegal ? "Mbyll njoftimin ↑" : "Lexo njoftimin e plotë →"}
                  </button>
                  {showLegal && (
                    <div className="field-note">
                      <strong>Kufijtë e mjedisit QA</strong>
                      <p>
                        Pëlqimi vlen vetëm për këtë test publik, mund të tërhiqet nga portali dhe nuk
                        autorizon komunikim të jashtëm. Para prodhimit kërkohen tekst i miratuar, bazë
                        ligjore, afat ruajtjeje dhe kontakt i verifikuar i privatësisë.
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <label className={`check-row ${form.declaration ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={form.declaration}
                  onChange={(event) => update("declaration", event.target.checked)}
                />
                <span>
                  <strong>Deklaroj se po përdor vetëm të dhëna testimi.</strong>
                  <small>Deklarata e aplikantit · e domosdoshme</small>
                </span>
              </label>
              <label className={`check-row ${form.politicalDataConsent ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={form.politicalDataConsent}
                  onChange={(event) => update("politicalDataConsent", event.target.checked)}
                />
                <span>
                  <strong>
                    Jap pëlqim të qartë për përpunimin QA të të dhënave që zbulojnë bindje politike.
                  </strong>
                  <small>Pëlqim i veçantë · i tërheqshëm · i domosdoshëm për këtë rrjedhë</small>
                </span>
              </label>
              <label className={`check-row ${form.codeConsent ? "checked" : ""}`}>
                <input
                  type="checkbox"
                  checked={form.codeConsent}
                  onChange={(event) => update("codeConsent", event.target.checked)}
                />
                <span>
                  <strong>Pranoj kodin e sjelljes dhe procedurën e shqyrtimit njerëzor.</strong>
                  <small>Dokument i veçantë · e domosdoshme</small>
                </span>
              </label>
              <p className="consent-audit">
                <span aria-hidden="true">◇</span> Regjistrohen versioni, teksti i shfaqur, koha, mënyra e
                verifikimit dhe historia e tërheqjes.
              </p>
            </section>
          )}

          {step === 3 && (
            <section className="form-section">
              <div className="section-label">
                <div>
                  <strong>Aktivizo vetëm lidhjet që dëshiron</strong>
                  <p>Portali mbetet baza; çdo kanal tjetër është zgjedhje e jotja.</p>
                </div>
              </div>
              <div className="channel-card essential">
                <div>
                  <span className="channel-icon" aria-hidden="true">
                    ◇
                  </span>
                  <div>
                    <strong>Njoftimet brenda portalit</strong>
                    <p>Njoftime për statusin, sigurinë dhe veprimet që kërkon vetë.</p>
                  </div>
                </div>
                <span>THELBËSORE</span>
              </div>
              {[
                ["email", "Email", "E"],
                ["sms", "SMS", "S"],
                ["phone", "Telefon", "T"],
                ["push", "Njoftime push", "P"],
              ].map(([key, label, icon]) => (
                <label className={`channel-card ${form.channels[key] ? "selected" : ""}`} key={key}>
                  <div>
                    <span className="channel-icon" aria-hidden="true">
                      {icon}
                    </span>
                    <div>
                      <strong>{label}</strong>
                      <p>Komunikim opsional; mund ta çaktivizosh në çdo kohë.</p>
                    </div>
                  </div>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={form.channels[key]}
                      onChange={(event) =>
                        update("channels", { ...form.channels, [key]: event.target.checked })
                      }
                    />
                    <i />
                  </span>
                </label>
              ))}
              <div className="field-note">
                <strong>Asnjë kanal i jashtëm nuk është aktiv paraprakisht.</strong>
                <p>
                  Komunikimi politik apo promovues me email, SMS ose telefon kërkon pëlqim paraprak të
                  veçantë.
                </p>
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="form-section">
              <div className="section-label">
                <div>
                  <strong>Zgjidh pa presion</strong>
                  <p>Opsioni “Pa kontribut” është i pari dhe ka të njëjtën peshë në aplikim.</p>
                </div>
              </div>
              <div className="equal-rights">
                <span aria-hidden="true">=</span>
                <div>
                  <strong>Të drejtat nuk varen nga pagesa.</strong>
                  <p>Të gjithë anëtarët ruajnë të njëjtat të drejta statutore, pavarësisht shumës.</p>
                </div>
              </div>
              <div className="cadence-tabs">
                <button
                  type="button"
                  aria-pressed={form.cadence === "monthly"}
                  className={form.cadence === "monthly" ? "active" : ""}
                  onClick={() => update("cadence", "monthly")}
                >
                  Çdo muaj
                </button>
                <button
                  type="button"
                  aria-pressed={form.cadence === "one_time"}
                  className={form.cadence === "one_time" ? "active" : ""}
                  onClick={() => update("cadence", "one_time")}
                >
                  Njëherësh
                </button>
              </div>
              <div className="amount-grid">
                {[0, 5, 12, 20, -1].map((amount) => (
                  <button
                    type="button"
                    key={amount}
                    aria-pressed={form.contribution === amount}
                    className={form.contribution === amount ? "active" : ""}
                    onClick={() => update("contribution", amount)}
                  >
                    <span>{form.contribution === amount ? "✓" : ""}</span>
                    <strong>
                      {amount === 0 ? "Pa kontribut" : amount === -1 ? "Shumë tjetër" : `€${amount}`}
                    </strong>
                    <small>{amount === 0 ? "Vazhdo pa pagesë" : "Kontribut vullnetar"}</small>
                  </button>
                ))}
              </div>
              {form.contribution === -1 && (
                <label>
                  Shuma në euro
                  <input
                    type="number"
                    min="1"
                    max="2000"
                    value={form.custom}
                    onChange={(event) => update("custom", event.target.value)}
                  />
                </label>
              )}
              <div className="limit-meter">
                <div>
                  <span>Kufiri vjetor i konfiguruar</span>
                  <strong>€0 / €2,000</strong>
                </div>
                <div>
                  <i style={{ width: "0%" }} />
                </div>
                <p>
                  Kufiri €2,000 përdoret vetëm për testim. Rregulli për përdorim real kërkon verifikim dhe
                  miratim. Kjo faqe nuk merr pagesë.
                </p>
              </div>
            </section>
          )}

          {step === 5 && (
            <section className="form-section review-stack">
              <div className="section-label">
                <div>
                  <strong>Një kontroll i fundit</strong>
                  <p>Çdo pjesë mund të ndryshohet pa humbur pjesën tjetër.</p>
                </div>
              </div>
              <div className="review-grid">
                <div className="review-card">
                  <span>LLOGARIA</span>
                  <strong>{form.email}</strong>
                  <small>Aplikim i lidhur me këtë llogari</small>
                  <button type="button" onClick={() => goToStep(0)}>
                    Ndrysho
                  </button>
                </div>
                <div className="review-card">
                  <span>APLIKANTI</span>
                  <strong>
                    {form.firstName} {form.lastName}
                  </strong>
                  <small>
                    {form.municipality} · {form.center}
                    <br />
                    {organizationUnit(form.pointId)?.name || "Pa pikë"}
                  </small>
                  <button type="button" onClick={() => goToStep(1)}>
                    Ndrysho
                  </button>
                </div>
                <div className="review-card">
                  <span>KOMUNIKIMI</span>
                  <strong>{selectedChannels.length ? "Kanalet e zgjedhura" : "Vetëm portali"}</strong>
                  <small>
                    {selectedChannels.length
                      ? `Portal, ${selectedChannels.join(", ")}`
                      : "Vetëm brenda portalit"}
                  </small>
                  <button type="button" onClick={() => goToStep(3)}>
                    Ndrysho
                  </button>
                </div>
                <div className="review-card">
                  <span>KONTRIBUTI</span>
                  <strong>
                    {form.contribution === 0
                      ? "Pa kontribut"
                      : form.contribution === -1
                        ? `€${form.custom || 0}`
                        : `€${form.contribution}`}
                  </strong>
                  <small>
                    {form.contribution === 0
                      ? "Asnjë ndikim në aplikim"
                      : `${form.cadence === "monthly" ? "Mujor" : "Njëherësh"} · pa pagesë në QA`}
                  </small>
                  <button type="button" onClick={() => goToStep(4)}>
                    Ndrysho
                  </button>
                </div>
              </div>
              <div className="submit-confirm">
                <span aria-hidden="true">◇</span>
                <div>
                  <strong>Çfarë ruhet?</strong>
                  <p>
                    Ruhen të dhënat e testimit, Qendra, Pika provizore, pëlqimet, zgjedhja e kontributit dhe
                    referenca. Identifikuesi ruhet i maskuar.
                  </p>
                </div>
              </div>
            </section>
          )}

          {error && (
            <div ref={errorRef} className="form-error" role="alert" tabIndex={-1}>
              <span aria-hidden="true">!</span>
              <div>
                <strong>Kontrollo këtë hap</strong>
                <p>{error}</p>
              </div>
            </div>
          )}
          <div className="flow-actions">
            <div>
              <span>{stepDetails[step].note.toUpperCase()}</span>
              <strong>{stepDetails[step].label}</strong>
            </div>
            {step > 0 && (
              <button type="button" className="back-action" onClick={() => goToStep(step - 1)}>
                ← Kthehu
              </button>
            )}
            {step < stepDetails.length - 1 ? (
              <button
                type="button"
                className="button"
                onClick={(event) => {
                  event.preventDefault();
                  next();
                }}
              >
                Përfundo hapin <span aria-hidden="true">→</span>
              </button>
            ) : (
              <button type="submit" className="button" disabled={sending}>
                {sending ? "Duke ruajtur…" : "Dorëzo aplikimin →"}
              </button>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
