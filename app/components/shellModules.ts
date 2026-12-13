import type { ShellIconName } from "./ShellIcon";

export type ShellVariant = "member" | "admin";

type ModuleMeta = {
  icon: ShellIconName;
  /** One line under the module name in the command palette. */
  hint: string;
  /** Extra words people type when they look for the module. */
  keywords: string;
  /** What the pending badge of this module counts, for screen readers. */
  badge?: string;
};

/*
 * The consoles hand the shell only an id, a label and a short label per module.
 * Everything else the shell shows about a module is derived here from the id,
 * so a console can add or reorder modules without touching the shell.
 */
const member: Record<string, ModuleMeta> = {
  dashboard: {
    icon: "home",
    hint: "Aplikimi yt, njoftimet dhe takimet e ardhshme",
    keywords: "kreu fillimi ballina statusi aplikimi kartela",
  },
  events: {
    icon: "calendar",
    hint: "Kalendari dhe regjistrimet e tua në takime",
    keywords: "takim takime kalendar regjistrim aktivitet",
  },
  notifications: {
    icon: "bell",
    hint: "Njoftimet e ekipit dhe përgjigjet për kërkesat e tua",
    keywords: "mesazh mesazhe lajmërim kutia të palexuara",
    badge: "të palexuara",
  },
  ideas: {
    icon: "lightbulb",
    hint: "Paraqit një propozim dhe ndiq përgjigjen e ekipit",
    keywords: "sugjerim sugjerime propozim mendim",
  },
  voting: {
    icon: "ballot",
    hint: "Konsultimet ku ke të drejtë pjesëmarrjeje",
    keywords: "votë voto sondazh anketë konsultim",
    badge: "të hapura",
  },
  volunteer: {
    icon: "heart",
    hint: "Shpreh interes për një aktivitet vullnetar",
    keywords: "vullnetar vullnetare angazhim ndihmë",
  },
  contributions: {
    icon: "wallet",
    hint: "Historia e kontributeve vullnetare",
    keywords: "donacion donacione pagesë dëftesë faturë kontribut",
  },
  privacy: {
    icon: "user",
    hint: "Preferencat dhe kërkesat për të dhënat e tua",
    keywords: "profil llogari të dhëna eksport fshirje korrigjim preferenca cilësime kanale",
  },
};

const admin: Record<string, ModuleMeta> = {
  dashboard: {
    icon: "home",
    hint: "Pamja operative sipas rolit aktiv",
    keywords: "kreu paneli pasqyra fillimi",
  },
  structure: {
    icon: "structure",
    hint: "Niveli kombëtar, Qendrat dhe Pikat",
    keywords: "qendra qendrat pika pikat njësi hierarki organizim",
  },
  applications: {
    icon: "clipboard",
    hint: "Shqyrtim njerëzor me arsye të dokumentuara",
    keywords: "aplikim aplikime shqyrtim miratim refuzim kërkesë",
    badge: "në pritje",
  },
  members: {
    icon: "users",
    hint: "Kërkim sipas emrit, numrit dhe statusit",
    keywords: "anëtar anëtarë regjistër kërkim",
  },
  population: {
    icon: "database",
    hint: "Kapaciteti, importet me pako dhe gjurmueshmëria",
    keywords: "import importe të dhëna pako kapacitet popullsi",
  },
  activations: {
    icon: "key",
    hint: "Lidhja e një anëtari ekzistues me llogarinë e tij",
    keywords: "aktivizim aktivizo kod lidhje llogari",
    badge: "në shqyrtim",
  },
  events: {
    icon: "calendar",
    hint: "Kapacitet, dukshmëri dhe regjistrime",
    keywords: "takim takime kalendar ngjarje regjistrim",
  },
  finance: {
    icon: "banknote",
    hint: "Kontributet vullnetare dhe pajtimi",
    keywords: "financa kontribut pagesë pajtim eksport",
  },
  communications: {
    icon: "megaphone",
    hint: "Mesazhe vetëm për audiencë me pëlqim të verifikuar",
    keywords: "mesazh fushatë njoftim email sms audiencë komunikim",
  },
  voting: {
    icon: "ballot",
    hint: "Pyetje, audiencë, afat dhe rregull rezultati",
    keywords: "votë votim sondazh anketë konsultim rezultat",
  },
  suggestions: {
    icon: "lightbulb",
    hint: "Idetë e anëtarëve dhe përgjigjet e dokumentuara",
    keywords: "ide sugjerim sugjerime propozim moderim",
  },
  privacy: {
    icon: "shield",
    hint: "Kërkesat për të dhëna, me afate dhe përgjegjësi",
    keywords: "privatësi privatësia eksport fshirje korrigjim kërkesë",
    badge: "të hapura",
  },
  cms: {
    icon: "document",
    hint: "Draft, versionim dhe publikim i auditueshëm",
    keywords: "përmbajtje faqe publikim draft përkthim version",
  },
  security: {
    icon: "lock",
    hint: "Kontrollet, plani për incidente dhe gjurma e auditit",
    keywords: "siguri audit auditi seancë seanca gjurmë",
  },
};

const fallback: ModuleMeta = { icon: "dot", hint: "", keywords: "" };

export function moduleMeta(variant: ShellVariant, id: string): ModuleMeta {
  return (variant === "member" ? member : admin)[id] ?? fallback;
}

/** Lower-cased and stripped of diacritics, so "privatesia" finds "Privatësia". */
export function searchKey(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("sq").trim();
}
