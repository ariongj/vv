"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ConceptBar, ProvisionalMark } from "../components/SiteChrome";

type ActivationRecord = {
  reference_number: string;
  status: string;
  review_reason?: string | null;
  created_at: number;
};

export function ActivationDemo() {
  const [memberNo, setMemberNo] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<ActivationRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");

  const fetchActivation = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/demo?scope=activation", { signal });
    const data = (await response.json()) as { activations?: ActivationRecord[]; error?: string };
    if (!response.ok) throw new Error(data.error || "Kërkesat nuk u ngarkuan.");
    return data.activations?.[0] ?? null;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setResult(await fetchActivation());
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : "Kërkesat nuk u ngarkuan.");
    } finally {
      setLoading(false);
    }
  }, [fetchActivation]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchActivation(controller.signal)
      .then((record) => setResult(record))
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setLoadError(caught instanceof Error ? caught.message : "Kërkesat nuk u ngarkuan.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchActivation]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate_membership", memberNumber: memberNo, email }),
      });
      const data = (await response.json()) as { reference?: string; status?: string; error?: string };
      if (!response.ok || !data.reference) throw new Error(data.error || "Kërkesa nuk u ruajt.");
      setResult({
        reference_number: data.reference,
        status: data.status || "human_review",
        created_at: Date.now(),
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ndodhi një gabim.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flow-page">
      <ConceptBar />
      <header className="flow-header">
        <ProvisionalMark />
        <a href="/">Mbyll</a>
      </header>
      <section className="activation-shell">
        <div className="section-kicker">ANËTAR EKZISTUES</div>
        <h1>
          {loading
            ? "Duke kontrolluar kërkesat e tua…"
            : result
              ? result.status === "verified"
                ? "Anëtarësimi u lidh."
                : result.status === "rejected"
                  ? "Kërkesa u mbyll."
                  : "Kërkesa është në verifikim."
              : "Lidhe anëtarësimin me llogarinë tënde."}
        </h1>
        {loading ? (
          <div className="admin-load-panel" role="status">
            <span className="admin-loader" />
            <div>
              <strong>Duke ngarkuar…</strong>
            </div>
          </div>
        ) : loadError ? (
          <div className="admin-load-panel error" role="alert">
            <span>!</span>
            <div>
              <strong>{loadError}</strong>
              <p>Forma është ndalur derisa të kontrollohet historiku yt, që të mos krijohet dublikatë.</p>
              <button type="button" onClick={() => void load()}>
                Provo përsëri →
              </button>
            </div>
          </div>
        ) : result ? (
          <>
            <p>
              {result.review_reason ||
                "Numri dhe emaili QA u përputhën me regjistrin e testimit. Një person i autorizuar ende duhet ta miratojë lidhjen."}
            </p>
            <div className="reference-box">
              <span>Referenca · {result.status}</span>
              <strong>{result.reference_number}</strong>
            </div>
            <div className="success-actions">
              <a className="button" href="/portal">
                Hap portalin →
              </a>
              {result.status === "rejected" && (
                <button className="text-link" type="button" onClick={() => setResult(null)}>
                  Provo me një numër tjetër
                </button>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={submit} className="activation-form">
            <div className="demo-notice">
              <strong>Mjedis publik QA</strong>
              <span>Përdor një numër VV-QA nga regjistri i testimit dhe një email @example.com.</span>
            </div>
            <label>
              Numri i anëtarësisë
              <input
                value={memberNo}
                onChange={(e) => setMemberNo(e.target.value)}
                placeholder="VV-QA-…"
                required
              />
            </label>
            <label>
              Emaili i regjistruar
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="emri@example.com"
                required
              />
              <small>
                Duhet të përputhet saktë me emailin e rekordit QA. Pas përputhjes, koordinatori merr vendimin
                njerëzor.
              </small>
            </label>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button className="button" type="submit" disabled={busy}>
              {busy ? "Duke ruajtur…" : "Vazhdo verifikimin →"}
            </button>
            <p>Rekordi lidhet vetëm pas vendimit të koordinatorit dhe njoftimi ruhet në portalin tënd.</p>
          </form>
        )}
      </section>
    </main>
  );
}
