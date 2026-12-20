/**
 * The identifier prefix of administrator sessions minted under the credential
 * in force on the Node runtime, or null on any other runtime.
 *
 * The prefix holds a fingerprint of the administrator address and password,
 * keyed with the session secret so it reveals nothing about either. Every
 * administrator session whose identifier carries another fingerprint is
 * revoked, at startup and whenever it is presented, so changing the password
 * ends the sessions opened before the change for good: setting the earlier
 * password again does not bring them back.
 */
export async function adminSessionPrefix(): Promise<string | null> {
  if (process.env.VV_HOSTINGER_RUNTIME !== "1") return null;
  const secret = process.env.VV_SESSION_SECRET || "";
  const email = (process.env.VV_QA_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.VV_QA_ADMIN_PASSWORD || "";
  // Without a full configuration nobody can sign in as administrator, and no
  // session minted earlier stays valid.
  if (secret.length < 32 || !email || !password) return "session-admin-unconfigured-";
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(`admin-session-tag:${email}\n${password}`)),
  );
  const tag = [...signature.slice(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `session-admin-${tag}-`;
}
