"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Art } from "../components/Art";
import { SafeLink as Link } from "../components/SafeLink";
import { ShellIcon } from "../components/ShellIcon";
import { FormErrorSummary, FormField, FormProblem } from "../components/FormField";
import { IDEA_CATEGORIES, oneOf } from "@/app/api/demo/rules";
import { formatDate, formatNumber } from "@/lib/format";
import { clearDraft, readDraft, writeDraft } from "./drafts";
import { errorText, PortalError, Problem, problemOf, Suggestion, suggestionState } from "./portal-data";
import { Chip, EmptyState, Note, ProblemNote } from "./ui";

const TITLE_MIN = 4;
const TITLE_MAX = 120;
const DESCRIPTION_MAX = 2000;
/** What the data API stores when an idea arrives without a description. */
const NO_DESCRIPTION = "[DEMO CONTENT REDACTED]";

type Fields = "title" | "category" | "description";
type Visibility = "team" | "anonymous";
type IdeaDraft = { title: string; category: string; description: string; visibility: Visibility };
const DRAFT = "idea";
const isIdeaDraft = (value: unknown): value is IdeaDraft => {
  const draft = value as Partial<IdeaDraft> | null;
  return (
    typeof draft?.title === "string" &&
    typeof draft.description === "string" &&
    oneOf(IDEA_CATEGORIES, draft.category) &&
    (draft.visibility === "team" || draft.visibility === "anonymous")
  );
};
type FieldErrors = Partial<Record<Fields, string>>;
const fieldIds: Record<Fields, string> = {
  title: "idea-title",
  category: "idea-category",
  description: "idea-description",
};

// The same limits the data API applies, so a refusal is the exception.
function validate(title: string, description: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!title) errors.title = "Shkruaj titullin e idesë.";
  else if (title.length < TITLE_MIN || title.length > TITLE_MAX)
    errors.title = `Titulli duhet të ketë ndërmjet ${TITLE_MIN} dhe ${TITLE_MAX} shenjash.`;
  if (!description) errors.description = "Përshkruaj idenë me disa fjali.";
  else if (description.length > DESCRIPTION_MAX)
    errors.description = `Përshkrimi mund të ketë më së shumti ${formatNumber(DESCRIPTION_MAX)} shenja.`;
  return errors;
}

export function Ideas({
  items,
  owner,
  onSubmit,
  focus = null,
  onFocused,
}: {
  items: Suggestion[];
  /** The account the draft belongs to. */
  owner: string;
  /** Stores the idea and refreshes the list; rejects with a PortalError. */
  onSubmit: (body: Record<string, unknown>) => Promise<void>;
  /** An idea another screen pointed to, such as a notice of the team's reply: it is brought into view. */
  focus?: { id: string } | null;
  /** Called once that idea has been shown, so it is shown only once. */
  onFocused?: () => void;
}) {
  // A draft written before switching modules or signing in again opens as it was left.
  const [restored] = useState(() => readDraft(DRAFT, owner, isIdeaDraft));
  const [composing, setComposing] = useState(Boolean(restored));
  const [title, setTitle] = useState(restored?.title ?? "");
  const [category, setCategory] = useState<string>(restored?.category ?? IDEA_CATEGORIES[0]);
  const [description, setDescription] = useState(restored?.description ?? "");
  const [visibility, setVisibility] = useState<Visibility>(restored?.visibility ?? "team");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formProblem, setFormProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const sending = useRef(false);
  const summary = useRef<HTMLDivElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const [focusSummary, setFocusSummary] = useState(0);
  const titles = useRef(new Map<string, HTMLHeadingElement>());
  // The idea pointed to stays marked while the module is open, after the pointer itself is spent.
  const [arrived, setArrived] = useState(focus);
  const [pointed, setPointed] = useState(focus?.id ?? "");
  if (focus !== arrived) {
    setArrived(focus);
    if (focus) setPointed(focus.id);
  }

  useEffect(() => {
    if (focusSummary) summary.current?.focus();
  }, [focusSummary]);
  useEffect(() => {
    if (sent) confirmation.current?.focus();
  }, [sent]);
  useEffect(() => {
    if (composing) titleInput.current?.focus();
  }, [composing]);
  // Coming from a notice: the idea is brought into view and its title takes focus, after the shell has focused
  // the heading. The reply under it starts open.
  useEffect(() => {
    if (!focus) return;
    const timer = window.setTimeout(() => {
      const title = titles.current.get(focus.id);
      onFocused?.();
      if (!title) return;
      title.scrollIntoView({ block: "center" });
      title.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focus, onFocused]);
  useEffect(() => {
    if (!composing) return;
    if (title || description) writeDraft(DRAFT, owner, { title, category, description, visibility });
    else clearDraft(DRAFT, owner);
  }, [composing, owner, title, category, description, visibility]);

  function openForm() {
    setSent(false);
    setComposing(true);
  }
  function closeForm() {
    setComposing(false);
    setErrors({});
    setFormProblem(null);
    clearDraft(DRAFT, owner);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const found = validate(cleanTitle, cleanDescription);
    setErrors(found);
    setFormProblem(null);
    if (Object.keys(found).length) {
      setFocusSummary((count) => count + 1);
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      await onSubmit({
        title: cleanTitle,
        category,
        description: cleanDescription,
        isPrivate: visibility === "team",
        publishAnonymously: visibility === "anonymous",
      });
      setTitle("");
      setDescription("");
      setVisibility("team");
      setComposing(false);
      setSent(true);
      clearDraft(DRAFT, owner);
    } catch (caught) {
      const fallback = "Ideja nuk u dërgua. Teksti yt mbetet këtu; provo përsëri.";
      const field = caught instanceof PortalError ? caught.field : undefined;
      if (field === "title" || field === "category" || field === "description") {
        setErrors({ [field]: errorText(caught, fallback) });
        setFocusSummary((count) => count + 1);
      } else setFormProblem(problemOf(caught, fallback));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const problems: FormProblem[] = (Object.keys(fieldIds) as Fields[])
    .filter((field) => errors[field])
    .map((field) => ({ fieldId: fieldIds[field], message: errors[field] }));

  return (
    <div className="pt-split">
      <div className="pt-stack">
        {sent && (
          <div ref={confirmation} tabIndex={-1} className="pt-focus-target">
            <Note tone="success">
              <strong>Ideja u dërgua.</strong> Ekipi i Qendrës e lexon dhe statusi i saj ndryshon në listën më
              poshtë.
            </Note>
          </div>
        )}
        {composing ? (
          <section className="pt-card" aria-labelledby="idea-form-title">
            <div className="pt-head">
              <div>
                <h2 id="idea-form-title">Ide e re</h2>
                <p>Fushat me yll janë të detyrueshme.</p>
              </div>
            </div>
            <form className="pt-form" onSubmit={submit} noValidate>
              <FormField
                label="Titulli"
                required
                id={fieldIds.title}
                error={errors.title}
                hint="Një fjali e shkurtër që e përmbledh idenë."
              >
                {(control) => (
                  <input
                    {...control}
                    ref={titleInput}
                    type="text"
                    value={title}
                    maxLength={TITLE_MAX}
                    autoComplete="off"
                    onChange={(event) => setTitle(event.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Kategoria" id={fieldIds.category} error={errors.category}>
                {(control) => (
                  <select {...control} value={category} onChange={(event) => setCategory(event.target.value)}>
                    {IDEA_CATEGORIES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                )}
              </FormField>
              <FormField
                label="Përshkrimi"
                required
                id={fieldIds.description}
                error={errors.description}
                hint={`${formatNumber(description.length)} nga ${formatNumber(DESCRIPTION_MAX)} shenja. Mos shkruaj emra personash ose të dhëna personale.`}
              >
                {(control) => (
                  <textarea
                    {...control}
                    rows={6}
                    value={description}
                    maxLength={DESCRIPTION_MAX}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                )}
              </FormField>
              <fieldset className="pt-choices">
                <legend>Kush mund ta lexojë idenë</legend>
                <label className="pt-option">
                  <input
                    type="radio"
                    name="idea-visibility"
                    checked={visibility === "team"}
                    onChange={() => setVisibility("team")}
                  />
                  <span>
                    Vetëm ekipi i Qendrës
                    <small>Ideja nuk publikohet askund.</small>
                  </span>
                </label>
                <label className="pt-option">
                  <input
                    type="radio"
                    name="idea-visibility"
                    checked={visibility === "anonymous"}
                    onChange={() => setVisibility("anonymous")}
                  />
                  <span>
                    Mund të publikohet pa emrin tim
                    <small>
                      Ekipi mund ta ndajë idenë me anëtarët e tjerë, gjithmonë pa identitetin tënd.
                    </small>
                  </span>
                </label>
              </fieldset>
              <FormErrorSummary
                title="Ideja nuk u dërgua. Kontrollo fushat e shënuara."
                problems={problems}
                summaryRef={summary}
              />
              {formProblem && (
                <ProblemNote
                  problem={formProblem}
                  module="ideas"
                  kept="Ideja jote mbetet e ruajtur në këtë skedë dhe të pret këtu pasi të kyçesh."
                />
              )}
              <div className="pt-form-actions">
                <button className="pt-btn" type="button" disabled={busy} onClick={closeForm}>
                  Anulo
                </button>
                <button className="button" type="submit" disabled={busy}>
                  {busy ? "Duke dërguar…" : "Dërgo idenë"}
                </button>
              </div>
            </form>
          </section>
        ) : null}
        <section className="pt-card pt-ideas" aria-labelledby="idea-list-title">
          {/* People putting notes on a wall heads the list; an empty list shows the same picture with its line. */}
          {items.length > 0 && (
            <Art name="ideja" className="pt-card-cover" eager sizes="(max-width: 1100px) 100vw, 760px" />
          )}
          <div className="pt-head">
            <div>
              <h2 id="idea-list-title">Idetë e tua</h2>
            </div>
            {!composing && items.length > 0 && (
              <button className="button button-small" type="button" onClick={openForm}>
                Ide e re
              </button>
            )}
          </div>
          {items.length ? (
            <ul className="pt-rows">
              {items.map((item) => {
                const state = suggestionState(item.status);
                const text = item.description && item.description !== NO_DESCRIPTION ? item.description : "";
                const reply = item.response_text?.trim() ?? "";
                return (
                  <li className={item.id === pointed ? "pt-idea is-focused" : "pt-idea"} key={item.id}>
                    <span className="pt-idea-icon" aria-hidden="true">
                      <ShellIcon name="lightbulb" size={20} />
                    </span>
                    <h3
                      tabIndex={-1}
                      ref={(node) => {
                        if (node) titles.current.set(item.id, node);
                        else titles.current.delete(item.id);
                      }}
                    >
                      {item.title}
                    </h3>
                    <div className="pt-idea-meta">
                      <Chip tone={state.tone}>{state.label}</Chip>
                      <span>{item.category}</span>
                      <span>
                        {item.private_submission ? "Vetëm për ekipin" : "Mund të publikohet pa emër"}
                      </span>
                      <span>
                        {item.created_at && item.updated_at > item.created_at
                          ? `Përditësuar më ${formatDate(item.updated_at)}`
                          : `Dërguar më ${formatDate(item.created_at ?? item.updated_at)}`}
                      </span>
                    </div>
                    {text && (
                      <details>
                        <summary>Përshkrimi që dërgove</summary>
                        <p>{text}</p>
                      </details>
                    )}
                    {reply && (
                      // The reply is what the member came back for, so it starts open.
                      <details open>
                        <summary>
                          {item.status === "closed" ? "Arsyeja e mbylljes nga ekipi" : "Përgjigjja e ekipit"}
                          {item.responded_at ? `, më ${formatDate(item.responded_at)}` : ""}
                        </summary>
                        <p>{reply}</p>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              art="ideja"
              title="Nuk ke dërguar ende asnjë ide."
              action={
                !composing && (
                  <button className="button button-small" type="button" onClick={openForm}>
                    Shkruaj një ide
                  </button>
                )
              }
            />
          )}
        </section>
      </div>
      <aside className="pt-aside" aria-labelledby="idea-guide-title">
        <span className="pt-eyebrow">Para se të dërgosh</span>
        <h3 id="idea-guide-title">Ideja më e dobishme është konkrete.</h3>
        <ul>
          <li>Përshkruaj problemin pa përmendur persona me emër.</li>
          <li>Trego kujt i ndihmon dhe ku.</li>
          <li>Sugjero një hap që mund të realizohet.</li>
        </ul>
        <p>
          Identiteti yt nuk publikohet kurrë bashkë me idenë. Ekipi i Qendrës sheh kush e dërgoi, që të mund
          të të përgjigjet.
        </p>
        <Link className="pt-link" href="/legal">
          Udhëzimet e komunitetit
        </Link>
      </aside>
    </div>
  );
}
