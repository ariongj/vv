import { inNativeShell, shareFile, ShareCancelled } from "./native-shell";

/** How a file left the page: a browser download, the share sheet of the iOS app, or nothing because it was closed. */
export type DownloadOutcome = "downloaded" | "shared" | "cancelled";

// Keep the link in the document and the Blob alive long enough for Chrome,
// Edge and mobile browsers to start the download before releasing it.
function browserDownload(filename: string, content: string, csv: boolean) {
  const url = URL.createObjectURL(
    new Blob([csv ? "\uFEFF" : "", content], {
      type: csv ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8",
    }),
  );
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
    browserDownload(filename, content, csv);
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
