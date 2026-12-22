/*
 * Photographs that stand beside a heading or a sentence carrying the meaning. They illustrate, they
 * do not report: none of them shows an event of the movement or a person taking part in one, so they
 * are decorative and their alt text is empty. The one documentary photograph of the site is in
 * site/MovementStory.tsx, with its credit.
 *
 * Each picture is served at two widths from public/photos: <name>-768.webp for phones and narrow
 * columns, <name>.webp (1536 wide) for wide screens. Both are 3:2. docs/PHOTOS.md lists where each
 * comes from and its licence. public/illustrations holds a drawing under every one of these names and at
 * the same sizes.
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
  return small ? `/photos/${name}-768.webp` : `/photos/${name}.webp`;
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
  [/kuvend|asamble|konference|zgjedhje|votim|forum|takim i hapur/, "kuvendi"],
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
