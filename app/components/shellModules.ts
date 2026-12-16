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
    hint: "Kalendari i takimeve dhe regjistrimet e tua",
    keywords: "takim takime kalendar regjistrim regjistrimet e mia aktivitet",
    badge: "të reja",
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
  requests: {
    icon: "clipboard",
    hint: "Bëj një kërkesë dhe ndiq përgjigjen e ekipit",
    keywords: "kërkesë kërkesa pyetje kopje eksport korrigjim tërheqje përgjigje afat",
  },
  privacy: {
    icon: "user",
    hint: "Të dhënat e tua dhe preferencat e kontaktit",
    keywords: "profil llogari të dhëna privatësi preferenca cilësime kanale hyrja",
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
    hint: "Kapaciteti dhe planet e thata të importit",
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
    hint: "Regjistri i kontributeve vullnetare dhe eksportet",
    keywords: "financa kontribut kontribute pagesë regjistër eksport",
  },
  communications: {
    icon: "megaphone",
    hint: "Njoftime në portal; email, SMS dhe push vetëm si provë",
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

/**
 * The id of the console's role switch. Its options are the roles the server
 * granted this staff account, named the way the console names them, and its
 * value is the role in use.
 */
export const ROLE_SWITCH_ID = "admin-role";

type RoleMeta = {
  icon: ShellIconName;
  /** The module the role is for; switching opens it. */
  module: string;
  /** One line under the command in the palette. */
  hint: string;
  /** Extra words people type when they look for the role or its work. */
  keywords: string;
};

const roles: Record<string, RoleMeta> = {
  coordinator: {
    icon: "clipboard",
    module: "dashboard",
    hint: "Aplikimet, anëtarët, ngjarjet dhe komunikimi",
    keywords: "rol koordinim koordinator aplikime anëtarë ngjarje",
  },
  finance: {
    icon: "banknote",
    module: "finance",
    hint: "Hap Financat: regjistri i kontributeve dhe eksportet",
    keywords: "rol financa financat kontribut kontribute pagesë regjistër eksport",
  },
  privacy: {
    icon: "shield",
    module: "privacy",
    hint: "Hap kërkesat e anëtarëve për të dhënat e tyre",
    keywords: "rol privatësi privatësia kërkesë kërkesa eksport korrigjim",
  },
  auditor: {
    icon: "lock",
    module: "security",
    hint: "Pamje vetëm për lexim dhe gjurma e auditit",
    keywords: "rol auditim auditor audit auditi gjurmë lexim",
  },
};

export function roleMeta(role: string): RoleMeta | null {
  return Object.hasOwn(roles, role) ? roles[role] : null;
}

/**
 * The console with another role, at the module that role is for. The address
 * carries the role, as the console's role switch writes it, and the server
 * opens it only for an account that holds the role.
 */
export function roleHref(role: string) {
  const meta = roleMeta(role);
  return meta && meta.module !== "dashboard" ? `/admin?rol=${role}#${meta.module}` : `/admin?rol=${role}`;
}

/** Lower-cased and stripped of diacritics, so "privatesia" finds "Privatësia". */
export function searchKey(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("sq").trim();
}
