/*
 * Screens of the portal as it runs in the test environment, with fictional people and data, served from
 * public/ekranet as 780 × 1560 pictures. They stand beside words that say what they show, so they are
 * decorative and their alt text is empty.
 */
export type PortalScreenName = "qendra" | "pergjigjja" | "takimi" | "vota";

/** A phone with one screen of the portal on it. */
export function PortalScreen({ name }: { name: PortalScreenName }) {
  return (
    <span className="hm-phone">
      <img src={`/ekranet/${name}.webp`} width={780} height={1560} alt="" loading="lazy" decoding="async" />
    </span>
  );
}
