// Where the public pages send a visitor for the movement's own content. This concept is not the
// official site and copies none of its content: it links out, and only through these addresses.
// The official site's canonical host is used throughout, without "www".

export const OFFICIAL_LINKS = {
  home: "https://vetevendosje.org/",
  statute: "https://vetevendosje.org/statuti/",
  organigram: "https://vetevendosje.org/organogrami/",
  centres: "https://vetevendosje.org/qendrat-2/",
  government: "https://vetevendosje.org/ministrite/",
  parliamentaryGroup: "https://vetevendosje.org/qeveria-2/",
  localGovernment: "https://vetevendosje.org/komunat-2/",
  municipalCouncillors: "https://vetevendosje.org/keshilltaret/",
  /** The programme "Alternativa", whole. */
  programme: "https://vetevendosje.org/krejt/",
  priorities: "https://vetevendosje.org/prioritetet/",
  news: "https://vetevendosje.org/lajme-2/",
  financialReports: "https://vetevendosje.org/raporte-2/",
  /** The movement's own article on its organisation and internal elections. */
  internalOrganisation:
    "https://vetevendosje.org/levizja-vetevendosje-drejt-fuqizimit-te-metejme-organizativ-dhe-procesit-te-zgjedhjeve-te-brendshme/",
} as const;

export type OfficialLinkName = keyof typeof OFFICIAL_LINKS;

/**
 * The statute as the Central Election Commission (KQZ) publishes it: the revision of 26 December 2021.
 * It is not a verified current text; the movement must confirm it before any official use.
 */
export const PUBLISHED_STATUTE_PDF =
  "https://kqz-ks.org/wp-content/uploads/2023/10/32.-Levizja-VETEEENDOSJE_Statuti.pdf";
