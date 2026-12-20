"use client";

import { useState, type ReactNode } from "react";
import { dateParts, formatNumber } from "@/lib/format";

/*
 * The small charts of the dashboard. Each one is drawn from records the console
 * already read for the role, never from an estimate: the figure says in words
 * what it counts, every bar carries its number, and a table under it gives the
 * same values for anyone who does not read the picture.
 *
 * Colours follow the data-visualization palette validated for the console's
 * light and dark surfaces (admin-visual.css): one blue for the series, a grey
 * for context, and orange for the second series of the week chart.
 */

const DAY = 86_400_000;
/** The height of the tallest column, in pixels; the number on its cap sits above it. */
const PLOT = 96;

/** The calendar day of a moment in Kosovo time, as the UTC midnight of that date. */
export function calendarDay(value: number) {
  const parts = dateParts(value);
  return parts ? Date.UTC(parts.year, parts.month - 1, parts.day) : Number.NaN;
}

/** Whole calendar days from one moment to another, in Kosovo time. */
export function daysBetween(from: number, to: number) {
  return Math.round((calendarDay(to) - calendarDay(from)) / DAY);
}

/** "28 dhj" for a calendar day kept as a UTC midnight, which is the same date in Kosovo. */
function shortDay(day: number) {
  const parts = dateParts(day);
  return parts ? `${parts.day} ${parts.monthShort}` : "";
}

export type BarRow = {
  key: string;
  label: string;
  value: number;
  /** Drawn in the series colour; the other rows are context in grey. */
  emphasis?: boolean;
};

type Legend = Array<{ label: string; tone: "series" | "context" | "second" }>;

function ChartFrame({
  title,
  note,
  legend,
  children,
}: {
  title: string;
  note: string;
  legend?: Legend;
  children: ReactNode;
}) {
  return (
    <figure className="viz-card">
      <figcaption>
        <h3>{title}</h3>
        <p>{note}</p>
      </figcaption>
      {legend && legend.length > 1 ? (
        <ul className="viz-legend" aria-hidden="true">
          {legend.map((item) => (
            <li key={item.label}>
              <i className={`viz-swatch ${item.tone}`} />
              {item.label}
            </li>
          ))}
        </ul>
      ) : null}
      {children}
    </figure>
  );
}

/** The same values as a table, closed until someone opens it. */
function TableView({ head, rows }: { head: string[]; rows: Array<Array<string | number>> }) {
  return (
    <details className="viz-table">
      <summary>Shfaq si tabelë</summary>
      <table>
        <thead>
          <tr>
            {head.map((cell, column) => (
              <th key={cell} scope="col" className={column ? "end" : undefined}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[0])}>
              {row.map((cell, column) =>
                column ? (
                  <td key={column} className="end">
                    {typeof cell === "number" ? formatNumber(cell) : cell}
                  </td>
                ) : (
                  <th key={column} scope="row">
                    {cell}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/*
 * Horizontal bars on one baseline, in the order the rows are given: a pipeline
 * or an age band keeps its natural order. The number sits at the end of each
 * bar; under the pointer the row also gives its share of the whole.
 */
export function BarChart({
  title,
  note,
  rows,
  unit,
  legend,
  valueHead,
  empty,
}: {
  title: string;
  note: string;
  rows: BarRow[];
  /** What one unit is, for the summary read by assistive technology: "aplikime". */
  unit: string;
  legend?: Legend;
  /** The heading of the value column in the table view. */
  valueHead: string;
  /** Said instead of the bars when every row is zero. */
  empty: string;
}) {
  const [hovered, setHovered] = useState("");
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const max = Math.max(1, ...rows.map((row) => row.value));
  const summary = `${title}: ${rows.map((row) => `${row.label} ${formatNumber(row.value)}`).join(", ")}. Gjithsej ${formatNumber(total)} ${unit}.`;
  return (
    <ChartFrame title={title} note={note} legend={total ? legend : undefined}>
      {total ? (
        <>
          <div className="viz-bars" role="img" aria-label={summary}>
            {rows.map((row) => (
              <div
                key={row.key}
                className={hovered === row.key ? "viz-bar-row hovered" : "viz-bar-row"}
                onPointerEnter={() => setHovered(row.key)}
                onPointerLeave={() => setHovered("")}
              >
                <span className="viz-bar-label">{row.label}</span>
                <span className="viz-bar-plot">
                  <i
                    className={row.emphasis === false ? "context" : "series"}
                    style={{ width: row.value ? `${Math.max(2, (row.value / max) * 100)}%` : 0 }}
                  />
                  <b>{formatNumber(row.value)}</b>
                </span>
                {hovered === row.key ? (
                  <span className="viz-tip">
                    <strong>{formatNumber(row.value)}</strong> nga {formatNumber(total)} ·{" "}
                    {Math.round((row.value / total) * 100)}%
                  </span>
                ) : null}
              </div>
            ))}
          </div>
          <TableView head={["", valueHead]} rows={rows.map((row) => [row.label, row.value])} />
        </>
      ) : (
        <p className="viz-empty">{empty}</p>
      )}
    </ChartFrame>
  );
}

export type WeekItem = { at: number; second: boolean };

/*
 * Columns for the calendar weeks from this one on, each split in two: the
 * series (published) at the base and the second kind (drafts) on top, with
 * the total on the cap. A week is Monday to Sunday in Kosovo time.
 */
export function WeekColumns({
  title,
  note,
  items,
  now,
  weeks,
  names,
  empty,
}: {
  title: string;
  note: string;
  items: WeekItem[];
  now: number;
  weeks: number;
  /** The names of the two kinds, as the legend shows them: ["Të publikuara", "Drafte"]. */
  names: [series: string, second: string];
  empty: string;
}) {
  const [hovered, setHovered] = useState(-1);
  const today = calendarDay(now);
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  const columns = Array.from({ length: weeks }, (_, week) => ({
    start: monday + week * 7 * DAY,
    series: 0,
    second: 0,
  }));
  for (const item of items) {
    const week = Math.floor((calendarDay(item.at) - monday) / (7 * DAY));
    if (week < 0 || week >= weeks) continue;
    if (item.second) columns[week].second += 1;
    else columns[week].series += 1;
  }
  const label = (start: number) => (start === monday ? "Kjo javë" : shortDay(start));
  const max = Math.max(1, ...columns.map((column) => column.series + column.second));
  const total = columns.reduce((sum, column) => sum + column.series + column.second, 0);
  const summary = `${title}: ${columns
    .map(
      (column) =>
        `${label(column.start)} ${formatNumber(column.series)} ${names[0].toLowerCase()}, ${formatNumber(column.second)} ${names[1].toLowerCase()}`,
    )
    .join("; ")}.`;
  return (
    <ChartFrame
      title={title}
      note={note}
      legend={
        total
          ? [
              { label: names[0], tone: "series" },
              { label: names[1], tone: "second" },
            ]
          : undefined
      }
    >
      {total ? (
        <>
          <div className="viz-columns" role="img" aria-label={summary}>
            {columns.map((column, week) => {
              const sum = column.series + column.second;
              return (
                <div
                  key={column.start}
                  className={hovered === week ? "viz-column hovered" : "viz-column"}
                  onPointerEnter={() => setHovered(week)}
                  onPointerLeave={() => setHovered(-1)}
                >
                  <span className="viz-column-plot">
                    <b className={sum ? undefined : "zero"}>{formatNumber(sum)}</b>
                    {column.second ? (
                      <i className="second" style={{ height: `${(column.second / max) * PLOT}px` }} />
                    ) : null}
                    {column.series ? (
                      <i className="series" style={{ height: `${(column.series / max) * PLOT}px` }} />
                    ) : null}
                  </span>
                  <span className="viz-column-label">{label(column.start)}</span>
                  {hovered === week ? (
                    <span className="viz-tip">
                      <span>
                        <i className="viz-key series" />
                        <strong>{formatNumber(column.series)}</strong> {names[0].toLowerCase()}
                      </span>
                      <span>
                        <i className="viz-key second" />
                        <strong>{formatNumber(column.second)}</strong> {names[1].toLowerCase()}
                      </span>
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <TableView
            head={["Java", names[0], names[1]]}
            rows={columns.map((column) => [
              column.start === monday ? "Kjo javë" : `Java e ${shortDay(column.start)}`,
              column.series,
              column.second,
            ])}
          />
        </>
      ) : (
        <p className="viz-empty">{empty}</p>
      )}
    </ChartFrame>
  );
}
