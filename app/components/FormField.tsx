import { useId, type ReactNode, type Ref } from "react";

/** The attributes a control needs so its label, hint and error belong to it. */
export type FieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
};

type FormFieldProps = {
  label: ReactNode;
  /** Short help that stays visible under the control. */
  hint?: ReactNode;
  /** The problem with this answer, in Albanian. Empty or missing means the field is fine. */
  error?: ReactNode;
  /** Marks the field as required for assistive technology and shows the marker. */
  required?: boolean;
  /** Shows "opsionale" after the label; use it instead of marking every other field as required. */
  optional?: boolean;
  /** A fixed id, needed when an error summary links to the control. Generated when left out. */
  id?: string;
  /** Ids of further help that belongs to the control, such as a list of password rules rendered elsewhere. */
  describedBy?: string;
  className?: string;
  /** Receives the attributes to spread on the input, select or textarea. */
  children: (control: FieldControlProps) => ReactNode;
};

/**
 * One field: a visible label, the control, an optional hint and the error text
 * next to the control it concerns. The error is linked through
 * aria-describedby and aria-invalid, so it is read together with the field.
 *
 *   <FormField label="Emri" required error={errors.firstName} id="apliko-firstName">
 *     {(control) => <input {...control} name="firstName" value={firstName} onChange={...} />}
 *   </FormField>
 */
export function FormField({
  label,
  hint,
  error,
  required,
  optional,
  id,
  describedBy: extraDescription,
  className,
  children,
}: FormFieldProps) {
  const generated = useId();
  const controlId = id ?? generated;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const invalid = error !== undefined && error !== null && error !== false && error !== "";
  const describedBy = [invalid ? errorId : null, hint ? hintId : null, extraDescription || null]
    .filter(Boolean)
    .join(" ");

  const control: FieldControlProps = { id: controlId };
  if (describedBy) control["aria-describedby"] = describedBy;
  if (invalid) control["aria-invalid"] = true;
  if (required) control["aria-required"] = true;

  return (
    <div
      className={["form-field", className].filter(Boolean).join(" ")}
      data-invalid={invalid ? "" : undefined}
    >
      <label className="form-field-label" htmlFor={controlId}>
        {/* One child, so label rules that lay labels out as a column keep the text and its marker on a line. */}
        <span className="form-field-label-text">
          {label}
          {required ? (
            <span className="form-field-required" aria-hidden="true">
              *
            </span>
          ) : null}
          {optional ? <span className="form-field-optional">opsionale</span> : null}
        </span>
      </label>
      {children(control)}
      {hint ? (
        <p className="form-field-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {invalid ? (
        <p className="form-field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export type FormProblem = {
  /** The id of the control the message concerns; the summary links to it. */
  fieldId?: string;
  message: ReactNode;
};

type FormErrorSummaryProps = {
  /** One sentence above the list, for example "Kontrollo fushat e shënuara." */
  title: ReactNode;
  problems: FormProblem[];
  /** Focus this element after a failed submit so the problems are announced and reachable. */
  summaryRef?: Ref<HTMLDivElement>;
  className?: string;
};

/**
 * The problems of a form in one announced block, each linking to its field.
 * Render it above the form's actions and move focus to it after a failed
 * submit; it renders nothing while there are no problems.
 */
export function FormErrorSummary({ title, problems, summaryRef, className }: FormErrorSummaryProps) {
  if (problems.length === 0) return null;
  return (
    <div
      className={["form-error-summary", className].filter(Boolean).join(" ")}
      role="alert"
      tabIndex={-1}
      ref={summaryRef}
    >
      <p className="form-error-summary-title">{title}</p>
      <ul>
        {problems.map((problem, index) => (
          <li key={problem.fieldId ?? index}>
            {problem.fieldId ? <a href={`#${problem.fieldId}`}>{problem.message}</a> : problem.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
