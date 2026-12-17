/*
 * Illustrations made for this concept. Every picture is a generated flat drawing in the site's
 * colours: no real person, place, event, flag or logo appears in any of them, and none of them
 * records something that happened. They sit beside a heading or a sentence that carries the
 * meaning, so they are decorative and their alt text is empty.
 *
 * Each picture is served at two widths from public/illustrations: <name>-768.webp for phones and
 * narrow columns, <name>.webp (1536 wide) for wide screens. Both are 3:2.
 */
export const ART_NAMES = [
  "takimi",
  "vullnetaret",
  "stenda",
  "qendra",
  "kuvendi",
  "njoftimet",
  "punetoria",
  "mbremja",
  "aplikimi",
  "votimi",
  "ideja",
] as const;

export type ArtName = (typeof ART_NAMES)[number];

export function artSrc(name: ArtName, small = false): string {
  return small ? `/illustrations/${name}-768.webp` : `/illustrations/${name}.webp`;
}

export function Art({
  name,
  className,
  sizes = "(max-width: 760px) 100vw, 50vw",
  eager = false,
}: {
  name: ArtName;
  className?: string;
  /** The width the picture takes on screen, so the browser fetches the smaller file where it is enough. */
  sizes?: string;
  /** For the picture at the top of a page: fetched at once instead of when it scrolls into view. */
  eager?: boolean;
}) {
  return (
    <img
      className={className ? `art ${className}` : "art"}
      src={artSrc(name)}
      srcSet={`${artSrc(name, true)} 768w, ${artSrc(name)} 1536w`}
      sizes={sizes}
      width={1536}
      height={1024}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={eager ? "high" : undefined}
    />
  );
}

/** Lower case without the Albanian diacritics, so "Punëtori" and "punetori" match the same word. */
function fold(text: string): string {
  return text.toLocaleLowerCase("sq").replace(/ë/g, "e").replace(/ç/g, "c");
}

/*
 * Events carry no kind, so the picture is chosen from words in the title. The first rule that
 * matches wins: "Punëtori për vullnetarët" is a workshop and "Mbrëmje me vullnetarët" a social
 * evening, before the plain volunteer rule. Anything else is shown as a meeting.
 */
const EVENT_RULES: ReadonlyArray<readonly [RegExp, ArtName]> = [
  [/punetori|trajnim|kurs|seminar/, "punetoria"],
  [/mbremje|feste|darke|koktej|shoqeror/, "mbremja"],
  [/pastrim|park|gjelber|mbjell|peme|ambient/, "vullnetaret"],
  [/kuvend|asamble|konference|zgjedhje|votim/, "kuvendi"],
  [/vullnetar|stende|terren|shperndarje/, "stenda"],
  [/konsultim|\bide(?:ja|te)?\b|propozim|debat/, "ideja"],
];

export function eventArt(title: string): ArtName {
  const folded = fold(title);
  for (const [pattern, name] of EVENT_RULES) {
    if (pattern.test(folded)) return name;
  }
  return "takimi";
}
