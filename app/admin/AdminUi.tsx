"use client";

import {
  CSSProperties,
  FormEvent,
  Fragment,
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from "react";
import { Art, type ArtName } from "../components/Art";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
import { sessionHasEnded, subscribeToSession } from "./adminApi";
import type { StateText, Tone } from "./adminText";

export { ShellIcon, type ShellIconName } from "../components/ShellIcon";

/** The glyph each tone carries, so a state never rests on its colour alone. */
const TONE_ICON: Record<Tone, ShellIconName> = {
  success: "check",
  warning: "clock",
  danger: "alert",
  info: "spark",
  neutral: "minusCircle",
};

/** A stored state as a word on a tinted chip; the colour and the glyph repeat what the word says. */
export function StatePill({ state }: { state: StateText }) {
  return (
    <span className={`state-pill ${state.tone}`}>
      <ShellIcon name={TONE_ICON[state.tone] ?? "minusCircle"} size={13} />
      {state.label}
    </span>
  );
}

export type Column<Row> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** The cell that names the record: first and unlabelled when rows become cards on a phone. */
  primary?: boolean;
  /** Amounts and dates that are compared down the column. */
  align?: "end";
  /** The buttons of the row. */
  actions?: boolean;
  /** Left out on narrow desk screens, where the remaining columns need the room. */
  minor?: boolean;
  /** A grid track size; columns without one share what is left. */
  width?: string;
  /** The list is ordered by this column; pressing the header turns the order around. */
  sort?: { direction: "ascending" | "descending"; onToggle: () => void; disabled?: boolean };
};

type AdminTableProps<Row> = {
  /** Names the table for assistive technology. */
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  /** An opened row: content shown directly under it, across the table. */
  detail?: (row: Row) => ReactNode;
  /** Shown instead of the table when there are no rows. */
  empty: ReactNode;
  /** The picture beside the empty message. */
  emptyArt?: ArtName;
  /** A reload is running: the rows stay readable and are marked as busy. */
  busy?: boolean;
  className?: string;
};

/*
 * The one table of the console. A grid with a header that stays under the top
 * bar while the list scrolls; on a phone every row becomes a card and each
 * value carries its column name. The table roles are written out because the
 * layout is a grid, so assistive technology still reads rows and columns.
 */
export function AdminTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  detail,
  empty,
  emptyArt,
  busy,
  className,
}: AdminTableProps<Row>) {
  if (rows.length === 0)
    return emptyArt ? (
      <div className="empty-state table-none with-art">
        <Art name={emptyArt} className="empty-art" sizes="220px" />
        <div className="empty-copy">{empty}</div>
      </div>
    ) : (
      <div className="empty-state table-none">{empty}</div>
    );
  const tracks = (minor: boolean) =>
    columns
      .filter((column) => minor || !column.minor)
      .map((column) => column.width ?? (column.actions ? "max-content" : "minmax(0, 1fr)"))
      .join(" ");
  const style = { "--tracks": tracks(true), "--tracks-narrow": tracks(false) } as CSSProperties;
  return (
    <div className={["data-table-wrap", className].filter(Boolean).join(" ")} aria-busy={busy || undefined}>
      <div className="data-table" role="table" aria-label={caption} style={style}>
        <div className="data-head" role="rowgroup">
          <div role="row">
            {columns.map((column) => (
              <span
                key={column.id}
                role="columnheader"
                className={cellClass(column)}
                aria-sort={column.sort?.direction}
              >
                {column.actions ? (
                  <span className="sr-only">Veprimet</span>
                ) : column.sort ? (
                  <button
                    type="button"
                    className="sort-button"
                    aria-disabled={column.sort.disabled || undefined}
                    onClick={() => {
                      if (!column.sort?.disabled) column.sort?.onToggle();
                    }}
                  >
                    {column.header}
                    <span className="sr-only">
                      {column.sort.direction === "ascending"
                        ? ", më të vjetrat në krye; shtyp për më të rejat"
                        : ", më të rejat në krye; shtyp për më të vjetrat"}
                    </span>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                      <path
                        d={column.sort.direction === "ascending" ? "M8 3l4 5H4z" : "M8 13l4-5H4z"}
                        fill="currentColor"
                      />
                    </svg>
                  </button>
                ) : (
                  column.header
                )}
              </span>
            ))}
          </div>
        </div>
        <div className="data-body" role="rowgroup">
          {rows.map((row, position) => {
            const opened = detail?.(row);
            // Every second row is tinted, so a long row can be followed across the table.
            const classes = ["data-row", position % 2 ? "tinted" : "", opened ? "opened" : ""];
            return (
              <Fragment key={rowKey(row)}>
                <div role="row" className={classes.filter(Boolean).join(" ")}>
                  {columns.map((column) => (
                    <div
                      key={column.id}
                      role="cell"
                      className={cellClass(column)}
                      data-label={column.primary || column.actions ? undefined : column.header}
                    >
                      {column.cell(row)}
                    </div>
                  ))}
                </div>
                {opened ? (
                  <div role="row" className="detail-row">
                    <div role="cell">{opened}</div>
                  </div>
                ) : null}
              </Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function cellClass<Row>(column: Column<Row>) {
  return (
    [
      column.primary ? "primary" : "",
      column.align === "end" ? "end" : "",
      column.actions ? "actions" : "",
      column.minor ? "minor" : "",
    ]
      .filter(Boolean)
      .join(" ") || undefined
  );
}

/** The name of a record with a second line under it: a reference, a place, a short note. */
export function RecordName({ name, note }: { name: ReactNode; note?: ReactNode }) {
  return (
    <span className="record-name">
      <strong>{name}</strong>
      {note ? <small>{note}</small> : null}
    </span>
  );
}

export type FilterOption = { id: string; label: string; count?: number };

type FilterChipsProps = {
  /** Names the group of filter buttons, for example "Statusi i aplikimit". */
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (id: string) => void;
  /** Inside the toolbar of a table the chips have no frame of their own. */
  inToolbar?: boolean;
  /** An id for the pressed chip, where focus can go when the row a person worked on leaves the list. */
  pressedId?: string;
};

/* One choice out of a few: which part of the list is shown. The totals are real record counts. */
export function FilterChips({ label, options, value, onChange, inToolbar, pressedId }: FilterChipsProps) {
  return (
    <div className={inToolbar ? "filter-chips" : "filter-chips standalone"} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          key={option.id}
          id={value === option.id ? pressedId : undefined}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
          {option.count !== undefined && <span className="filter-count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

type TableToolbarProps = {
  filterLabel: string;
  filters: FilterOption[];
  filter: string;
  onFilter: (id: string) => void;
  search?: {
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    /** The text the list is filtered by right now; a clear button appears while there is one. */
    applied: string;
    onClear: () => void;
  };
  busy?: boolean;
  /** An id for the pressed chip, where focus can go when a record leaves the list. */
  pressedId?: string;
};

/* Filters and search of a list. It stays under the top bar while the list scrolls. */
export function TableToolbar({
  filterLabel,
  filters,
  filter,
  onFilter,
  search,
  busy,
  pressedId,
}: TableToolbarProps) {
  const inputId = useId();
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy) search?.onSubmit();
  }
  return (
    <div className="table-toolbar" aria-busy={busy || undefined}>
      <FilterChips
        label={filterLabel}
        options={filters}
        value={filter}
        onChange={onFilter}
        inToolbar
        pressedId={pressedId}
      />
      {search && (
        <form className="table-search" role="search" onSubmit={submit}>
          <label className="sr-only" htmlFor={inputId}>
            {search.label}
          </label>
          <input
            id={inputId}
            type="search"
            value={search.value}
            placeholder={search.placeholder}
            maxLength={50}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => search.onChange(event.target.value)}
          />
          {search.applied && (
            <button type="button" className="admin-button quiet" onClick={search.onClear}>
              <ShellIcon name="close" size={16} />
              Pastro
            </button>
          )}
          <button type="submit" className="admin-button primary" aria-disabled={busy || undefined}>
            <ShellIcon name="search" size={16} />
            Kërko
          </button>
        </form>
      )}
    </div>
  );
}

type PaginationProps = {
  /** What the rows are, for the sentence under the list, as one and as many: ["aplikim", "aplikime"]. */
  nouns: [one: string, many: string];
  shown: number;
  limit: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  busy?: boolean;
};

/* Keyset paging: the list moves a page at a time and never loads the whole register. */
export function Pagination({
  nouns,
  shown,
  limit,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  busy,
}: PaginationProps) {
  // The buttons stay focusable while a page loads and at either end of the
  // list: a disabled button would drop the keyboard focus to the page.
  const press = (allowed: boolean, go: () => void) => () => {
    if (allowed && !busy) go();
  };
  return (
    <nav className="table-pagination" aria-label={`Faqet e listës: ${nouns[1]}`}>
      <p aria-live="polite">
        {shown} {shown === 1 ? nouns[0] : nouns[1]} në këtë faqe · maksimumi {limit} për faqe
        {busy ? " · duke lexuar…" : !hasNext && hasPrevious ? " · fundi i listës" : ""}
      </p>
      {(hasPrevious || hasNext) && (
        <div>
          <button
            type="button"
            className="admin-button"
            aria-disabled={busy || !hasPrevious || undefined}
            onClick={press(hasPrevious, onPrevious)}
          >
            <span className="flip-icon">
              <ShellIcon name="chevron" size={16} />
            </span>
            Faqja e mëparshme
          </button>
          <button
            type="button"
            className="admin-button"
            aria-disabled={busy || !hasNext || undefined}
            onClick={press(hasNext, onNext)}
          >
            Faqja tjetër
            <ShellIcon name="chevron" size={16} />
          </button>
        </div>
      )}
    </nav>
  );
}

/* A module that is still reading its data: the shape of the list, not a blank area. */
export function ModuleLoading({ label }: { label: string }) {
  return (
    <div className="module-state loading" role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

/* A module whose data could not be read: what happened and a way to try again. */
export function ModuleFailure({
  title,
  message,
  onRetry,
  busy,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  busy?: boolean;
}) {
  const ended = useSessionEnded();
  return (
    <div className="module-state failed" role="alert">
      <span className="module-state-icon">
        <ShellIcon name="alert" size={22} />
      </span>
      <strong>{title}</strong>
      <p>{message}</p>
      {ended ? (
        <SignInAgain />
      ) : (
        <button type="button" className="admin-button primary" onClick={onRetry} disabled={busy}>
          <ShellIcon name="refresh" size={16} />
          {busy ? "Duke provuar…" : "Provo përsëri"}
        </button>
      )}
    </div>
  );
}

/** Where a person signs in again; the console page knows the address for its runtime. */
export const SignInContext = createContext("/login?mode=admin&return_to=%2Fadmin");

export function useSessionEnded() {
  return useSyncExternalStore(subscribeToSession, sessionHasEnded, () => false);
}

/** A link that opens the sign-in page in a new tab, so what is typed here is kept. */
export function SignInAgain({ quiet }: { quiet?: boolean }) {
  const href = useContext(SignInContext);
  return (
    <a
      className={quiet ? "admin-button" : "admin-button primary"}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      Hyr përsëri
      <span className="sr-only"> (hapet në një skedë të re)</span>
    </a>
  );
}

/** Opens the audit log filtered to one record; null where the console offers no log. */
export const AuditTrailContext = createContext<((query: string) => void) | null>(null);

/** A way from a record to the log entries about it, found by its reference or title. */
export function AuditTrailLink({ query, name }: { query: string; name: string }) {
  const open = useContext(AuditTrailContext);
  if (!open || !query.trim()) return null;
  return (
    <p className="detail-trail">
      <button type="button" className="admin-button quiet" onClick={() => open(query)}>
        <ShellIcon name="activity" size={16} />
        Gjurma në audit<span className="sr-only"> për {name}</span>
      </button>
    </p>
  );
}

/** Shown wherever work continues while the session has ended: the page and every open dialog. */
export function SessionNotice() {
  const ended = useSessionEnded();
  if (!ended) return null;
  return (
    <div className="admin-notice warning session-notice" role="alert">
      <strong>Seanca ka përfunduar.</strong>
      <p>
        Hyr përsëri në skedën e re që hapet; ajo që ke shkruar këtu mbetet. Pastaj kthehu këtu dhe provo
        përsëri.
      </p>
      <SignInAgain quiet />
    </div>
  );
}

/* Label and value pairs of one record, in the opened row or in a dialog. */
export function RecordFacts({ facts }: { facts: Array<[label: string, value: ReactNode]> }) {
  return (
    <dl className="record-facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* The heading of a module section, with its glyph and room for its main action on the right. */
export function SectionHead({
  title,
  note,
  icon,
  children,
}: {
  title: string;
  /** One short line under the heading; anything longer belongs in a HelpNote. */
  note?: ReactNode;
  icon?: ShellIconName;
  children?: ReactNode;
}) {
  return (
    <div className={icon ? "section-head with-icon" : "section-head"}>
      {icon ? (
        <span className="section-icon">
          <ShellIcon name={icon} size={18} />
        </span>
      ) : null}
      <div>
        <h2>{title}</h2>
        {note ? <p>{note}</p> : null}
      </div>
      {children ? <div className="section-head-actions">{children}</div> : null}
    </div>
  );
}

/* A total that is real data, with the glyph of what was counted and the words that say it. */
export function Figure({
  label,
  value,
  note,
  icon,
  alert,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ShellIconName;
  /** The total asks for attention: something is late or waits. */
  alert?: boolean;
}) {
  return (
    <div className={alert ? "figure alert" : "figure"}>
      {icon ? (
        <span className="figure-icon">
          <ShellIcon name={icon} size={18} />
        </span>
      ) : null}
      <span>{label}</span>
      <strong>{value}</strong>
      {note ? <small>{note}</small> : null}
    </div>
  );
}

/* A notice inside a module: what to know before acting. Its glyph says whether it is a caution. */
export function Notice({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "warning";
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={`admin-notice ${tone} with-icon`}>
      <span className="notice-icon">
        <ShellIcon name={tone === "warning" ? "alert" : "info"} size={18} />
      </span>
      <div>
        {title ? <strong>{title}</strong> : null}
        <p>{children}</p>
      </div>
    </div>
  );
}

/* One line that says what this role may do here, instead of a paragraph about it. */
export function RoleHint({ children, icon = "eye" }: { children: ReactNode; icon?: ShellIconName }) {
  return (
    <p className="role-hint">
      <ShellIcon name={icon} size={16} />
      <span>{children}</span>
    </p>
  );
}

/* The longer explanation of a module, closed until someone asks for it. */
export function HelpNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="admin-help">
      <summary>
        <ShellIcon name="info" size={16} />
        {title}
        <span className="admin-help-chevron">
          <ShellIcon name="chevron" size={14} />
        </span>
      </summary>
      <div className="admin-help-body">{children}</div>
    </details>
  );
}

/* A list or a part of a module with nothing in it: a picture, one line and the way on. */
export function EmptyState({
  art,
  title,
  children,
  compact,
}: {
  art: ArtName;
  title: string;
  children?: ReactNode;
  /** Inside a narrow panel: the picture sits above the words. */
  compact?: boolean;
}) {
  return (
    <div className={compact ? "empty-state with-art compact" : "empty-state with-art"}>
      <Art name={art} className="empty-art" sizes="220px" />
      <div className="empty-copy">
        <strong>{title}</strong>
        {children}
      </div>
    </div>
  );
}

/* How long a record has waited, under its date: a clock and the words ("para 12 ditësh"). */
export function AgeChip({ children }: { children: ReactNode }) {
  return (
    <small className="age-chip">
      <ShellIcon name="clock" size={12} />
      {children}
    </small>
  );
}

/*
 * The button that opens a row of a list. It shows a chevron; its name says what
 * opening means for this record ("Shqyrto aplikimin …"), and the same verb
 * appears beside it under the pointer and the keyboard focus.
 */
export function RowToggle({
  id,
  expanded,
  verb,
  record,
  onClick,
}: {
  id?: string;
  expanded: boolean;
  /** What opening does: "Hap", "Shqyrto", "Lexo". */
  verb: string;
  /** The record in words, for the name of the button: "aplikimin APL-QA-7K2D". */
  record: string;
  onClick: () => void;
}) {
  const word = expanded ? "Mbyll" : verb;
  return (
    <button
      type="button"
      id={id}
      className="icon-button row-toggle"
      aria-expanded={expanded}
      onClick={onClick}
    >
      <ShellIcon name="chevron" size={18} />
      <span className="sr-only">
        {word} {record}
      </span>
      <span className="icon-tip" aria-hidden="true">
        {word}
      </span>
    </button>
  );
}

/**
 * After a write the control that was pressed is often gone: the row moved to
 * another state or left the filtered list. Focus moves to the first of the
 * named elements that exists once the page shows the new data, so a keyboard
 * or screen reader user continues where the change happened instead of at the
 * top of the page.
 */
export function focusSoon(...ids: string[]) {
  window.setTimeout(() => {
    window.requestAnimationFrame(() => {
      for (const id of ids) {
        const target = id ? document.getElementById(id) : null;
        if (target && target.getClientRects().length > 0) {
          target.focus();
          return;
        }
      }
    });
  }, 0);
}

/** The current time, refreshed every minute, so deadlines and "sot / nesër" stay true while a module is open. */
export function useNow(interval = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);
  return now;
}
