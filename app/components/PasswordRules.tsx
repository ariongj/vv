import { PASSWORD_RULES } from "./accountAccess";

/**
 * The password requirements as a list that ticks off while the person types.
 * It applies the same rules as the server, so a password that fills the list is accepted.
 */
export function PasswordRules({ id, password }: { id: string; password: string }) {
  return (
    <div className="password-rules" id={id}>
      <p>Fjalëkalimi duhet të ketë:</p>
      <ul>
        {PASSWORD_RULES.map((rule) => {
          const met = rule.met(password);
          return (
            <li key={rule.id} data-met={met ? "" : undefined}>
              <span aria-hidden="true">{met ? "✓" : "○"}</span>
              {rule.label}
              <span className="sr-only">{met ? " — plotësuar" : " — mungon"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
