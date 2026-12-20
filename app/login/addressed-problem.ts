// The refusal of a sign-in or registration form sent without script. The
// server redirects back with the kind of refusal and, when it belongs to one
// answer, the name of that field (field=email); never with what was typed.
// An answer left empty comes back as problem=empty, one that breaks the rule of
// its field as problem=invalid. Only the fixed sentences below are shown, so a
// link cannot put its own words on a page. The sign-in page and the landing
// card both read it.

import { PERSON_NAME_ALLOWED } from "@/app/api/demo/rules";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  displayNameError,
  emailError,
  namePartError,
  newPasswordError,
} from "@/app/components/accountAccess";

export type AddressedMode = "login" | "register" | "admin";
export type AddressedField = "displayName" | "firstName" | "lastName" | "email" | "password";

/** A refusal that reached a page through its address. */
export type AddressedProblem = {
  title: string;
  message: string;
  offerSignIn?: boolean;
  /** The field the refusal belongs to; the page marks it and the message links to it. */
  field?: AddressedField;
  /** What is shown beside that field. */
  fieldMessage?: string;
};

/** The fields of the sign-in page, and those of the landing card, which asks for the name in two parts. */
export const LOGIN_FIELDS: readonly AddressedField[] = ["displayName", "email", "password"];
export const CARD_FIELDS: readonly AddressedField[] = ["firstName", "lastName", "email", "password"];

/** One value of the address, whether it came once, several times or not at all. */
export function addressValue(value: string | string[] | undefined) {
  return typeof value === "string" ? value : Array.isArray(value) ? value[0] : undefined;
}

/** What the named field asks for when it was left empty: the words the page's own checks use. */
function emptySentence(field: AddressedField, mode: AddressedMode): string {
  const sentence =
    field === "displayName"
      ? displayNameError("")
      : field === "firstName" || field === "lastName"
        ? namePartError("", field === "firstName" ? "Emri" : "Mbiemri")
        : field === "email"
          ? emailError("")
          : mode === "register"
            ? newPasswordError("")
            : "Shkruaj fjalëkalimin.";
  return sentence ?? "Plotëso këtë fushë.";
}

/** What the named field needs when it was filled in against its rule, for the kind of form it belongs to. */
function fieldSentence(field: AddressedField, mode: AddressedMode): string {
  switch (field) {
    case "displayName":
    case "firstName":
      return `Emri duhet të ketë së paku dy shkronja dhe mund të përmbajë vetëm ${PERSON_NAME_ALLOWED}.`;
    case "lastName":
      return `Mbiemri duhet të ketë së paku dy shkronja dhe mund të përmbajë vetëm ${PERSON_NAME_ALLOWED}. Emri dhe mbiemri bashkë kanë më së shumti 80 shenja.`;
    // Sign-in refuses a filled-in email or password only for its length.
    case "email":
      return mode === "register"
        ? "Shkruaj një adresë testimi që mbaron me @example.com."
        : `Emaili mund të ketë më së shumti ${EMAIL_MAX_LENGTH} shenja.`;
    case "password":
      return mode === "register"
        ? "Fjalëkalimi duhet të ketë së paku 12 shenja, një shkronjë të madhe, një të vogël, një shifër dhe një simbol."
        : `Fjalëkalimi mund të ketë më së shumti ${PASSWORD_MAX_LENGTH} shenja.`;
  }
}

export function addressedProblem(
  problem: string | undefined,
  wait: string | undefined,
  mode: AddressedMode,
  field?: string,
  fields: readonly AddressedField[] = LOGIN_FIELDS,
): AddressedProblem | null {
  const title = mode === "register" ? "Llogaria nuk u krijua." : "Hyrja nuk u krye.";
  const minutes = Math.min(Math.max(Math.trunc(Number(wait) || 0), 0), 1440);
  const later =
    minutes > 1
      ? `pas rreth ${minutes} minutash`
      : minutes === 1
        ? "pas rreth një minute"
        : "pas pak minutash";
  // Only a field of this form, and a name only where the form asks for one.
  const named = fields.find(
    (candidate) =>
      candidate === field && (mode === "register" || candidate === "email" || candidate === "password"),
  );
  switch (problem) {
    case "credentials":
      return {
        title,
        message:
          mode === "admin"
            ? "Emaili ose fjalëkalimi nuk është i saktë për administratën. Llogaritë e anëtarëve hyjnë te skeda “Hyr si anëtar”."
            : "Emaili ose fjalëkalimi nuk është i saktë.",
      };
    case "exists":
      return {
        title: "Kjo llogari ekziston.",
        message: "Hyr me fjalëkalimin që zgjodhe kur e krijove, ose përdor një adresë tjetër testimi.",
        offerSignIn: true,
        ...(named === "email"
          ? { field: named, fieldMessage: "Me këtë adresë ekziston tashmë një llogari." }
          : {}),
      };
    case "empty": {
      // The server names the empty field every time; without one, the address was made up.
      if (!named) return null;
      const sentence = emptySentence(named, mode);
      return { title, message: sentence, field: named, fieldMessage: sentence };
    }
    case "invalid": {
      if (named) {
        const sentence = fieldSentence(named, mode);
        return { title, message: sentence, field: named, fieldMessage: sentence };
      }
      return {
        title,
        message:
          mode === "register"
            ? "Kontrollo fushat: emri me shkronja, një adresë që mbaron me @example.com dhe një fjalëkalim me së paku 12 shenja, me shkronjë të madhe e të vogël, shifër dhe simbol."
            : "Plotëso emailin dhe fjalëkalimin.",
      };
    }
    case "limited":
      return { title, message: `Shumë tentime nga ky shfletues. Provo përsëri ${later}.` };
    case "locked":
      return {
        title,
        message: `Kjo llogari është mbyllur përkohësisht pas disa tentimeve. Provo përsëri ${later}.`,
      };
    case "refused":
      return {
        title,
        message:
          mode === "register"
            ? "Kjo adresë nuk mund të përdoret për një llogari anëtari."
            : "Kërkesa nuk u pranua. Hap faqen e hyrjes nga kjo platformë dhe provo përsëri.",
        ...(named === "email" && mode === "register"
          ? { field: named, fieldMessage: "Përdor një adresë tjetër testimi që mbaron me @example.com." }
          : {}),
      };
    case "busy":
      return {
        title,
        message: "Kapaciteti i llogarive të testimit është plotësuar. Kontakto ekipin e testimit.",
      };
    case "failed":
      return { title, message: "Kërkesa nuk përfundoi. Provo përsëri." };
    default:
      return null;
  }
}
