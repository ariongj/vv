"use client";
import { useCallback, useEffect, useRef, useState } from "react";
type Role = "coordinator" | "finance" | "privacy" | "auditor";
type Entry = {
  id: string;
  actor_user_id?: string;
  action: string;
  target_type: string;
  target_id: string;
  safe_metadata_json: string;
  created_at: number;
};
export function AuditLog({ role }: { role: Role }) {
  const [items, setItems] = useState<Entry[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [loaded, setLoaded] = useState(0),
    [open, setOpen] = useState("");
  const sequence = useRef(0);
  const load = useCallback(
    async (nextCursor?: string) => {
      const run = ++sequence.current;
      setBusy(true);
      setError("");
      try {
        const params = new URLSearchParams({ scope: "audit", adminRole: role, query: filter });
        if (nextCursor) params.set("cursor", nextCursor);
        const response = await fetch(`/api/demo?${params}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Auditi nuk u ngarkua.");
        if (run !== sequence.current) return;
        setItems((old) =>
          nextCursor
            ? [...old, ...data.entries.filter((row: Entry) => !old.some((item) => item.id === row.id))]
            : data.entries,
        );
        setCursor(data.nextCursor);
        setLoaded(data.checkedAt);
      } catch (caught) {
        if (run === sequence.current)
          setError(caught instanceof Error ? caught.message : "Auditi nuk u ngarkua.");
      } finally {
        if (run === sequence.current) setBusy(false);
      }
    },
    [role, filter],
  );
  useEffect(() => {
    const tracker = sequence;
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      clearTimeout(timer);
      tracker.current++;
    };
  }, [load]);
  return (
    <section className="audit-log" aria-busy={busy}>
      <div className="panel-heading">
        <div>
          <span>AUDITI I SISTEMIT</span>
          <h2>Veprimet e regjistruara</h2>
          <p>
            {role === "auditor"
              ? "Auditori sheh auditin e përgjithshëm."
              : "Kjo pamje tregon vetëm veprimet e llogarisë tënde. Auditi i përgjithshëm kërkon rolin Auditor."}
          </p>
          <small>
            {loaded
              ? `Kontrolluar: ${new Date(loaded).toLocaleString("sq-AL")}. Kjo është koha e leximit, jo e veprimit.`
              : "Duke kontrolluar gjurmën e ruajtur…"}
          </small>
        </div>
        <button type="button" disabled={busy} onClick={() => void load()}>
          Rifresko auditin
        </button>
      </div>
      <form
        className="audit-search"
        onSubmit={(event) => {
          event.preventDefault();
          setFilter(query.trim());
        }}
      >
        <label>
          Kërko veprimin ose objektin
          <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={80} />
        </label>
        <button type="submit" disabled={busy}>
          Kërko
        </button>
      </form>
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => void load()}>
            Provo përsëri
          </button>
        </p>
      )}
      <div className="audit-list">
        {items.map((item) => (
          <article key={item.id}>
            <button
              type="button"
              aria-expanded={open === item.id}
              onClick={() => setOpen(open === item.id ? "" : item.id)}
            >
              <span>{new Date(item.created_at).toLocaleString("sq-AL")}</span>
              <strong>{item.action}</strong>
              <small>
                {item.target_type} · {item.target_id}
              </small>
              <b>Detaje</b>
            </button>
            {open === item.id && <pre>{item.safe_metadata_json}</pre>}
          </article>
        ))}
      </div>
      {!busy && !error && items.length === 0 && <p>Nuk ka hyrje për këtë fushë dhe kërkim.</p>}
      {busy && <p role="status">Duke ngarkuar auditin…</p>}
      <p>
        {items.length} hyrje të ngarkuara
        {cursor ? " · ka hyrje të tjera" : loaded ? " · fundi i rezultateve" : ""}
      </p>
      {cursor && (
        <button type="button" disabled={busy} onClick={() => void load(cursor)}>
          Ngarko më shumë
        </button>
      )}
    </section>
  );
}
