import { SafeLink as Link } from "../components/SafeLink";
import { formatDate } from "@/lib/format";
import type { PublicNotice } from "@/lib/public-site";

/** The languages a notice may be written in besides Albanian, as the sentence "Teksti është në …" needs them. */
const OTHER_LANGUAGE: Record<string, string> = { sr: "serbisht", en: "anglisht" };

/** The page of one notice. */
export function noticePath(id: string) {
  return `/njoftime/${encodeURIComponent(id)}`;
}

/** The moment for a <time> element, or nothing when the stored value is not a date. */
export function noticeDateTime(value: number) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** The language of a notice in words, when it is not Albanian. */
export function noticeLanguageName(language: string) {
  return OTHER_LANGUAGE[language] ?? null;
}

/**
 * The opening of a notice on one line: its first paragraph, cut at a word near `limit` characters. Used for
 * the list, for search results and for link previews.
 */
export function noticeExcerpt(body: string, limit = 200) {
  const first = body.trim().split(/\n\s*\n/)[0] ?? "";
  const line = first.replace(/\s+/g, " ").trim();
  if (line.length <= limit) return line;
  const cut = line.slice(0, limit - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

/**
 * Notices as rows, newest first as they arrive: the date, the title as the link to the notice and the opening
 * of the text. The whole row answers a click; only the title is a link, so a screen reader hears the title
 * alone. Plain text throughout: the body is never read as HTML.
 */
export function NoticeList({ notices }: { notices: PublicNotice[] }) {
  return (
    <ul className="vs-njoftime-list">
      {notices.map((notice) => {
        return (
          <li
            key={notice.id}
            className="vs-njoftime-item"
            lang={noticeLanguageName(notice.language) ? notice.language : undefined}
          >
            <time className="vs-njoftime-date" dateTime={noticeDateTime(notice.updated_at)} lang="sq">
              {formatDate(notice.updated_at)}
            </time>
            <h3 className="vs-njoftime-title">
              <Link className="vs-njoftime-link" href={noticePath(notice.id)}>
                {notice.title}
              </Link>
            </h3>
            <p className="vs-njoftime-excerpt">{noticeExcerpt(notice.body)}</p>
            <span className="vs-njoftime-arrow" aria-hidden="true">
              →
            </span>
          </li>
        );
      })}
    </ul>
  );
}
