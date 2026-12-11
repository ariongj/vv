"use client";

import { FormEvent, useState } from "react";

const PREFILL_KEY = "vv-enrollment-prefill-v2";

const initialValues = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  municipality: "Prishtinë",
};

const municipalities = [
  "Prishtinë",
  "Prizren",
  "Gjilan",
  "Ferizaj",
  "Pejë",
  "Gjakovë",
  "Mitrovicë",
  "Fushë Kosovë",
];

export function HeroEnrollmentForm() {
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState("");

  function update(key: keyof typeof initialValues, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function continueApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (values.firstName.trim().length < 2 || values.lastName.trim().length < 2) {
      setError("Shkruaj emrin dhe mbiemrin e testimit për të vazhduar.");
      return;
    }
    if (!/^[a-z0-9._%+-]+@(demo\.)?example\.com$/iu.test(values.email.trim())) {
      setError("Për QA përdor një email që përfundon me @example.com.");
      return;
    }

    try {
      window.sessionStorage.setItem(
        PREFILL_KEY,
        JSON.stringify({
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
          email: values.email.trim().toLowerCase(),
          municipality: values.municipality,
          phone: values.phone.trim(),
        }),
      );
    } catch {
      // The protected flow still opens without prefill if browser storage is unavailable.
    }

    window.location.assign("/login?mode=register&return_to=%2Fapliko");
  }

  return (
    <form className="hero-enrollment-form" onSubmit={continueApplication}>
      <div className="panel-topline">
        <span>Fillo aplikimin</span>
        <span className="secure-pill">Llogari personale</span>
      </div>
      <div className="progress-row">
        <span>Krijo llogarinë</span>
      </div>
      <div className="progress-track">
        <span />
      </div>
      <div className="hero-form-heading">
        <div>
          <strong>Të dhënat e para të aplikimit</strong>
          <p>Plotësoji një herë. I gjen në aplikim pasi të krijosh llogarinë ose të hysh.</p>
        </div>
        <span className="step-status">HAPI I PARË</span>
      </div>
      <div className="hero-form-grid">
        <label>
          Emri
          <input
            autoComplete="given-name"
            required
            minLength={2}
            value={values.firstName}
            onChange={(event) => update("firstName", event.target.value)}
            placeholder="Emri"
            aria-invalid={Boolean(error) && values.firstName.trim().length < 2}
          />
        </label>
        <label>
          Mbiemri
          <input
            autoComplete="family-name"
            required
            minLength={2}
            value={values.lastName}
            onChange={(event) => update("lastName", event.target.value)}
            placeholder="Mbiemri"
            aria-invalid={Boolean(error) && values.lastName.trim().length < 2}
          />
        </label>
        <label>
          Emaili për QA
          <input
            type="email"
            autoComplete="email"
            required
            value={values.email}
            onChange={(event) => update("email", event.target.value)}
            placeholder="emri@example.com"
            aria-describedby="hero-email-note"
          />
        </label>
        <label>
          Telefoni
          <input
            type="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={(event) => update("phone", event.target.value)}
            placeholder="Opsional"
          />
        </label>
        <label>
          Vendbanimi
          <select
            value={values.municipality}
            onChange={(event) => update("municipality", event.target.value)}
          >
            {municipalities.map((municipality) => (
              <option key={municipality}>{municipality}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="hero-form-note" id="hero-email-note">
        Për testim publik përdor një adresë @example.com. Mos vendos të dhëna personale reale.
      </p>
      {error && (
        <p className="hero-form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button hero-panel-action" type="submit">
        Krijo llogarinë dhe vazhdo <span aria-hidden="true">→</span>
      </button>
      <div className="trust-strip">
        <span aria-hidden="true">◇</span>
        <p>
          <strong>Ti e kontrollon dorëzimin.</strong>
          <br />
          Shqyrto të dhënat në hapin e fundit. Krijimi i llogarisë nuk e dorëzon aplikimin.
        </p>
      </div>
    </form>
  );
}
