// The public address of this deployment, used wherever an absolute link is
// required: social metadata, canonical links, robots and the sitemap.
// PUBLIC_APP_URL decides; without it each runtime falls back to its own QA
// address so a link never points at the other runtime's host.
const HOSTINGER_QA_ORIGIN = "https://mediumseagreen-ferret-808197.hostingersite.com";
const SITES_QA_ORIGIN = "https://anetari-platform-kosove.ariongj.chatgpt.site";

export function siteOrigin(): string {
  const configured = (process.env.PUBLIC_APP_URL || "").trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
    } catch {
      // An unusable value falls through to the runtime's default.
    }
  }
  return process.env.VV_HOSTINGER_RUNTIME === "1" ? HOSTINGER_QA_ORIGIN : SITES_QA_ORIGIN;
}
