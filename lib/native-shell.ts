/**
 * The iOS app in ios-app opens this site in a web view that cannot download files. There the Capacitor bridge is
 * present: a file is written to the app's cache and handed to the system share sheet, which offers Save to Files,
 * Mail and the other apps on the phone. The app also answers window.print with the system print dialog, and says
 * so through window.AnetariNative. In a browser none of this applies.
 */

type NativeBridge = {
  isNativePlatform?: () => boolean;
  nativePromise?: (plugin: string, method: string, options: Record<string, unknown>) => Promise<unknown>;
};

function bridge(): NativeBridge | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as { Capacitor?: NativeBridge }).Capacitor;
  return cap?.isNativePlatform?.() && typeof cap.nativePromise === "function" ? cap : null;
}

/** True inside the iOS app, where files go through the share sheet instead of a download. */
export function inNativeShell() {
  return bridge() !== null;
}

/** True when the page's print button works: in a browser, and in an iOS app that prints natively. */
export function canPrint() {
  if (!inNativeShell()) return true;
  const native = (window as unknown as { AnetariNative?: { print?: unknown } }).AnetariNative;
  return native?.print === true;
}

/** Someone closed the share sheet without choosing anything; that is not a failure. */
export class ShareCancelled extends Error {
  constructor() {
    super("Ndarja u anulua.");
    this.name = "ShareCancelled";
  }
}

/** Keeps a file name the cache folder accepts: letters, digits, dot, hyphen and underscore. */
function safeName(filename: string) {
  const cleaned = filename
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[.-]+/, "");
  return cleaned || "skedari.txt";
}

/** Writes the text to the app's cache and opens the share sheet for it. */
export async function shareFile(filename: string, content: string) {
  const cap = bridge();
  if (!cap?.nativePromise) throw new Error("Ndarja e skedarëve mungon jashtë aplikacionit.");
  const written = (await cap.nativePromise("Filesystem", "writeFile", {
    path: `eksporte/${safeName(filename)}`,
    data: content,
    directory: "CACHE",
    encoding: "utf8",
    recursive: true,
  })) as { uri?: string } | undefined;
  if (!written?.uri) throw new Error("Skedari nuk u ruajt në telefon. Provo përsëri.");
  try {
    await cap.nativePromise("Share", "share", {
      title: filename,
      dialogTitle: filename,
      files: [written.uri],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? "");
    if (/cancel/i.test(message)) throw new ShareCancelled();
    throw error;
  }
}
