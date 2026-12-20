import { signInPath } from "../login/destination";

/**
 * The way back when a session ends in the middle of an action, for example
 * after signing out in another tab: a link to sign in again that returns to
 * the same place. Put it next to the message that reports the refusal.
 *
 *   {problem.signedOut && <SignInAgain returnTo="/portal#ideas" />}
 */
export function SignInAgain({
  returnTo,
  className = "pt-btn",
  children = "Kyçu përsëri",
}: {
  /** Path and hash to open after signing in, such as "/portal#ideas" or "/admin#events". */
  returnTo: string;
  className?: string;
  children?: string;
}) {
  return (
    <a className={className} href={signInAgainHref(returnTo)}>
      {children}
    </a>
  );
}

/**
 * The sign-in address that comes back to returnTo, built the same way as every
 * other sign-in link: the #section travels inside return_to, and an /admin
 * page opens the administration tab. Anything but a local path returns to the start.
 */
export function signInAgainHref(returnTo: string) {
  return signInPath(returnTo);
}
