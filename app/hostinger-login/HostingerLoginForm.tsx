"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type AccessMode = "login" | "register" | "admin";

export function HostingerLoginForm({
  returnTo,
  initialMode = "login",
  initialEmail = "",
}: {
  returnTo: string;
  initialMode?: AccessMode;
  initialEmail?: string;
}) {
  const [mode, setMode] = useState<AccessMode>(initialMode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (initialEmail) return;
    const timer = window.setTimeout(() => {
      try {
        const saved = window.sessionStorage.getItem("vv-enrollment-prefill-v2");
        if (!saved) return;
        const parsed = JSON.parse(saved) as { email?: unknown; firstName?: unknown; lastName?: unknown };
        if (typeof parsed.email === "string") setEmail(parsed.email.slice(0, 254));
        const name = [parsed.firstName, parsed.lastName]
          .filter((value): value is string => typeof value === "string")
          .join(" ")
          .trim();
        if (name) setDisplayName(name.slice(0, 80));
      } catch {
        /* Browser storage is optional. */
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialEmail]);

  const strength = useMemo(
    () =>
      [
        password.length >= 12,
        /[A-Z]/u.test(password),
        /[a-z]/u.test(password),
        /\d/u.test(password),
        /[^A-Za-z0-9]/u.test(password),
      ].filter(Boolean).length,
    [password],
  );

  function changeMode(nextMode: AccessMode) {
    setMode(nextMode);
    setPassword("");
    setConfirmPassword("");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (mode === "register" && password !== confirmPassword) {
      setError("Fjalëkalimet nuk përputhen.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/hostinger-auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: mode === "register" ? "register" : "login",
          mode: mode === "admin" ? "admin" : "member",
          displayName,
          email,
          password,
          returnTo,
        }),
      });
      const payload = (await response.json()) as { error?: string; redirectTo?: string; userId?: string };
      if (!response.ok || !payload.redirectTo) throw new Error(payload.error || "Hyrja nuk përfundoi.");
      transferEnrollmentPrefill(mode !== "admin" ? payload.userId : undefined, email);
      window.location.assign(payload.redirectTo);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Hyrja nuk përfundoi.");
      setPending(false);
    }
  }

  return (
    <section className="account-access-card" aria-label="Hyrja dhe krijimi i llogarisë">
      <div className="access-tabs" role="tablist" aria-label="Zgjidh llojin e qasjes">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={mode === "login" ? "active" : ""}
          onClick={() => changeMode("login")}
        >
          Hyr si anëtar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className={mode === "register" ? "active" : ""}
          onClick={() => changeMode("register")}
        >
          Krijo llogari
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "admin"}
          className={mode === "admin" ? "active" : ""}
          onClick={() => changeMode("admin")}
        >
          Administrata
        </button>
      </div>
      <form className="hostinger-auth-form" onSubmit={submit}>
        <header>
          <span>
            {mode === "admin" ? "QASJE E AUTORIZUAR" : mode === "register" ? "LLOGARI E RE" : "MIRË SE ERDHE"}
          </span>
          <h2>
            {mode === "admin"
              ? "Hyr në administratë."
              : mode === "register"
                ? "Krijo llogarinë tënde."
                : "Vazhdo në portalin tënd."}
          </h2>
          <p>
            {mode === "admin"
              ? "Përdor llogarinë që të ka caktuar administratori i platformës."
              : mode === "register"
                ? "Me këtë llogari plotëson aplikimin dhe rikthehesh për të parë përgjigjen. Dorëzimi bëhet veçmas, pas rishikimit."
                : "Përdor emailin dhe fjalëkalimin që krijove."}
          </p>
        </header>
        {mode === "register" && (
          <label>
            <span>EMRI I TESTUESIT</span>
            <input
              type="text"
              autoComplete="name"
              minLength={2}
              maxLength={80}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="P.sh. Arta Berisha"
              required
            />
          </label>
        )}
        <label>
          <span>{mode === "admin" ? "EMAILI ADMINISTRATIV" : "EMAILI I LLOGARISË"}</span>
          <input
            type="email"
            autoComplete="username"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={mode === "admin" ? "admin@…" : "emri@example.com"}
            required
          />
        </label>
        <label>
          <span>FJALËKALIMI</span>
          <div className="password-field">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              minLength={mode === "register" ? 12 : undefined}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Fshih fjalëkalimin" : "Shfaq fjalëkalimin"}
            >
              {showPassword ? "Fshih" : "Shfaq"}
            </button>
          </div>
        </label>
        {mode === "register" && (
          <>
            <label>
              <span>KONFIRMO FJALËKALIMIN</span>
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </label>
            <div className="password-strength" aria-live="polite">
              <span>
                <i style={{ width: `${strength * 20}%` }} />
              </span>
              <small>
                {strength === 5
                  ? "Fjalëkalim i fortë"
                  : "12+ karaktere, shkronja të mëdha/vogla, numër dhe simbol"}
              </small>
            </div>
          </>
        )}
        {error && (
          <p className="hostinger-auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="button" type="submit" disabled={pending}>
          {pending
            ? "Duke u verifikuar…"
            : mode === "register"
              ? "Krijo llogarinë dhe vazhdo →"
              : mode === "admin"
                ? "Hyr në administratë →"
                : "Hyr në portal →"}
        </button>
        <p className="hostinger-auth-help">
          Mjedis publik QA: përdor vetëm adresa testimi <strong>@example.com</strong>. Mos vendos të dhëna
          personale apo kredenciale që përdor diku tjetër.
        </p>
      </form>
    </section>
  );
}

function transferEnrollmentPrefill(userId?: string, email?: string) {
  try {
    const key = "vv-enrollment-prefill-v2";
    const saved = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    if (saved && userId) {
      const prefill = JSON.parse(saved) as { email?: string };
      if (prefill.email?.trim().toLowerCase() === email?.trim().toLowerCase()) {
        window.sessionStorage.setItem(`${key}:${userId}`, saved);
      }
    }
  } catch {
    // Browser storage is optional; authentication remains functional without it.
  }
}
