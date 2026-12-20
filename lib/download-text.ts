import { inNativeShell, shareFile, ShareCancelled } from "./native-shell";

/** How a file left the page: a browser download, the share sheet of the iOS app, or nothing because it was closed. */
export type DownloadOutcome = "downloaded" | "shared" | "cancelled";

/** The kind of file a name says: a spreadsheet, a calendar or plain text. */
function mimeType(filename: string) {
  const name = filename.toLowerCase();
  if (name.endsWith(".csv")) return "text/csv;charset=utf-8";
  if (name.endsWith(".ics")) return "text/calendar;charset=utf-8";
  return "text/plain;charset=utf-8";
}

// Keep the link in the document and the Blob alive long enough for Chrome,
// Edge and mobile browsers to start the download before releasing it.
function browserDownload(filename: string, content: string) {
  const type = mimeType(filename);
  // The byte order mark lets spreadsheet apps read the Albanian letters of a CSV as UTF-8.
  const url = URL.createObjectURL(new Blob([type.startsWith("text/csv") ? "\uFEFF" : "", content], { type }));
  const anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = filename;
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

/**
 * Saves text as a file. In a browser it downloads; in the iOS app, whose web view cannot download, it opens the
 * share sheet. Rejects when the file could not be prepared.
 */
export async function downloadText(filename: string, content: string): Promise<DownloadOutcome> {
  if (!content || !filename) throw new Error("Skedari nuk u përgatit. Provo përsëri.");
  const csv = filename.toLowerCase().endsWith(".csv");
  if (!inNativeShell()) {
    browserDownload(filename, content);
    return "downloaded";
  }
  try {
    // The byte order mark lets spreadsheet apps read the Albanian letters of a CSV as UTF-8.
    await shareFile(filename, csv ? `\uFEFF${content}` : content);
    return "shared";
  } catch (error) {
    if (error instanceof ShareCancelled) return "cancelled";
    throw error;
  }
}
