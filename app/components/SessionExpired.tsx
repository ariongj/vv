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

/** The sign-in address that comes back to returnTo; anything but a local path returns to the start. */
export function signInAgainHref(returnTo: string) {
  const local = returnTo.startsWith("/") && !returnTo.startsWith("//") && !returnTo.includes("\\");
  return `/login?return_to=${encodeURIComponent(local ? returnTo : "/")}`;
}
