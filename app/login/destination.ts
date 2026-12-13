// Where sign-in leads, in words. Shared by the sign-in page on the server and
// the sign-in card in the browser, which also knows the #section of the address.

const PORTAL_SECTIONS: Record<string, string> = {
  events: "Ngjarjet",
  notifications: "Njoftimet",
  ideas: "Idetë dhe propozimet",
  voting: "Votimet",
  volunteer: "Vullnetarizmi",
  contributions: "Kontributet",
  privacy: "Profili dhe privatësia",
};

export function isAdministrationPath(path: string) {
  return /^\/admin(?:[/?#]|$)/u.test(path);
}

/** The page a visitor was on their way to, in words, so the sign-in card can say why it appeared. */
export function destinationName(returnTo: string): string | null {
  const [path, fragment = ""] = returnTo.split("#");
  const pathname = path.split("?")[0];
  if (pathname === "/apliko") return "Aplikimi për anëtarësim";
  if (pathname === "/aktivizo") return "Aktivizimi i llogarisë";
  if (isAdministrationPath(pathname)) return "Administrata";
  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    const section = PORTAL_SECTIONS[fragment];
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
