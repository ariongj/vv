// Source-text assertions must not depend on how the code is formatted.
// `compact` removes all whitespace so patterns describe tokens, not layout.
export const compact = (text) => text.replace(/\s+/g, "");

// The application wizard is several files (steps, model, review, status
// screens); assertions about "the wizard" read them as one text.
import { readdirSync, readFileSync } from "node:fs";

export function wizardSource() {
  const directory = new URL("../../app/apliko/", import.meta.url);
  return readdirSync(directory)
    .filter((name) => /\.tsx?$/.test(name))
    .sort()
    .map((name) => readFileSync(new URL(name, directory), "utf8"))
    .join("\n");
}
