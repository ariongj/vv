// Keep the link in the document and the Blob alive long enough for Chrome,
// Edge and mobile browsers to start the download before releasing it.
export function downloadText(filename: string, content: string) {
  if (!content || !filename) throw new Error("Skedari nuk u përgatit. Provo përsëri.");
  const csv = filename.toLowerCase().endsWith(".csv");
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
