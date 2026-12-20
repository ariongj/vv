// What leaves the app from the "Tjera" area: a contribution document or the
// contribution history as a file, through the phone's share sheet, and pages of
// the website, opened in the in-app browser.

import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as WebBrowser from "expo-web-browser";

import { PortalError } from "@/app/portal/portal-data";

import { requestText, webUrl } from "./api";

const NOT_PREPARED = "Dokumenti nuk u përgatit. Kthehu te kontributet dhe provo përsëri.";
const NO_SHARING =
  "Ky telefon nuk ofron ndarjen e skedarëve. Dokumentin e gjen edhe te portali në shfletues.";

type Kind = "text" | "csv";
const TYPES: Record<Kind, { mimeType: string; UTI: string }> = {
  text: { mimeType: "text/plain", UTI: "public.plain-text" },
  csv: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
};

/** Writes the text to a file in the cache and opens the share sheet with it. Throws a PortalError with a sentence. */
export async function shareTextFile(filename: string, content: string, kind: Kind, dialogTitle: string) {
  if (!(await Sharing.isAvailableAsync())) throw new PortalError(NO_SHARING);
  let uri: string;
  try {
    const file = new File(Paths.cache, filename);
    if (file.exists) file.delete();
    file.create();
    // The byte order mark lets spreadsheet apps read the Albanian letters of a CSV as UTF-8, as on the website.
    await file.write(kind === "csv" ? `\uFEFF${content}` : content);
    uri = file.uri;
  } catch {
    throw new PortalError(NOT_PREPARED);
  }
  await Sharing.shareAsync(uri, { ...TYPES[kind], dialogTitle });
}

/** The file name the server gives a contribution document: its reference with safe characters only. */
const receiptName = (reference: string) =>
  `${reference.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "kontributi"}.txt`;

/** Reads the document of one contribution (GET /api/contribution-receipt, plain text) and shares it. */
export async function shareContributionReceipt(id: string, reference: string) {
  let text: string;
  try {
    text = await requestText(`/api/contribution-receipt?id=${encodeURIComponent(id)}`);
  } catch (caught) {
    throw caught instanceof PortalError ? caught : new PortalError(NOT_PREPARED);
  }
  if (!text.trim()) throw new PortalError(NOT_PREPARED);
  await shareTextFile(receiptName(reference), text, "text", "Dokumenti i kontributit");
}

/** Opens a page of the website in the in-app browser, in the app's colours. */
export async function openWebPage(path: string, colors: { accentInk: string; surface: string }) {
  try {
    await WebBrowser.openBrowserAsync(webUrl(path), {
      controlsColor: colors.accentInk,
      toolbarColor: colors.surface,
    });
  } catch {
    // Another browser sheet is already open, or the page could not be shown; nothing to undo.
  }
}
