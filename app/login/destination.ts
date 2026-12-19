// Where sign-in leads, in words. Shared by the sign-in page on the server and
// the sign-in card in the browser, which also knows the #section of the address.

const PORTAL_SECTIONS: Record<string, string> = {
  events: "Ngjarjet",
  kalendari: "Kalendari i ngjarjeve",
  notifications: "Njoftimet",
  ideas: "Idetë dhe propozimet",
  voting: "Votimet",
  volunteer: "Vullnetarizmi",
  contributions: "Kontributet",
  requests: "Kërkesat e mia",
  privacy: "Profili dhe privatësia",
};
/** An address of one item, such as #votimi-poll-1, names the section that shows it. */
const PORTAL_ITEMS: Record<string, string> = { "ngjarja-": "events", "votimi-": "voting" };

function portalSection(fragment: string) {
  const prefix = Object.keys(PORTAL_ITEMS).find(
    (item) => fragment.startsWith(item) && fragment.length > item.length,
  );
  return PORTAL_SECTIONS[prefix ? PORTAL_ITEMS[prefix] : fragment];
}

export function isAdministrationPath(path: string) {
  return /^\/admin(?:[/?#]|$)/u.test(path);
}

/*
 * One way to carry a #section through sign-in: it travels inside return_to,
 * as in /login?return_to=%2Fportal%23privacy. The sign-in page sends it on,
 * and the server answers with it in redirectTo. A server redirect cannot see
 * the fragment of the page that asked for sign-in, so the browser leaves it on
 * the sign-in address instead; the sign-in card then folds it into return_to
 * with withSection(), and from there on only return_to is read.
 */

/** The fragment of an address when it names a section, such as "#privacy"; otherwise "". */
export function sectionHash(hash: string) {
  return /^#[A-Za-z][\w-]{0,63}$/u.test(hash) ? hash : "";
}

/** The return path with the section added, unless it already names one. */
export function withSection(returnTo: string, hash: string) {
  const section = sectionHash(hash);
  return section && !returnTo.includes("#") ? `${returnTo}${section}` : returnTo;
}

/**
 * The address that signs in and comes back to a page and its section, on the
 * tab that page belongs to. Anything but a local path comes back to the start.
 */
export function signInPath(returnTo: string) {
  const local = returnTo.startsWith("/") && !returnTo.startsWith("//") && !returnTo.includes("\\");
  const target = local ? returnTo : "/";
  const mode = isAdministrationPath(target) ? "admin" : "login";
  return `/login?mode=${mode}&return_to=${encodeURIComponent(target)}`;
}

/** The page a visitor was on their way to, in words, so the sign-in card can say why it appeared. */
export function destinationName(returnTo: string): string | null {
  const [path, fragment = ""] = returnTo.split("#");
  const pathname = path.split("?")[0];
  if (pathname === "/apliko") return "Aplikimi për anëtarësim";
  if (pathname === "/aktivizo") return "Aktivizimi i llogarisë";
  if (isAdministrationPath(pathname)) return "Administrata";
  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    const section = portalSection(fragment);
    return section ? `Portali i anëtarit · ${section}` : "Portali i anëtarit";
  }
  return null;
}

/** The browser title of each tab of the sign-in page. */
export const LOGIN_TITLES = {
  login: "Hyrja — Platforma e Anëtarësimit",
  register: "Krijo llogari — Platforma e Anëtarësimit",
  admin: "Hyrja e administratës — Platforma e Anëtarësimit",
} as const;
