import { chatGPTSignOutPath, getChatGPTUser, isAdminUser } from "../chatgpt-auth";
import type { PublicSession } from "./SiteChrome";

/**
 * The signed-in person as the public pages show them, or null for a visitor.
 * Server only: it reads the session, so it must not be imported by a client component.
 */
export async function getPublicSession(signOutReturnTo = "/"): Promise<PublicSession | null> {
  const user = await getChatGPTUser();
  if (!user) return null;
  return {
    displayName: user.displayName,
    email: user.email,
    admin: isAdminUser(user),
    signOutHref: chatGPTSignOutPath(signOutReturnTo),
  };
}
