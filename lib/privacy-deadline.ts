export function privacyDeadline(status: string, dueAt: number, now = Date.now()) {
  if (status === "completed" || status === "restricted")
    return { label: "E mbyllur", overdue: false, kind: "closed" };
  if (!Number.isFinite(dueAt) || dueAt <= 0)
    return { label: "Afati mungon", overdue: false, kind: "unknown" };
  const overdue = dueAt < now;
  return { label: overdue ? "Me vonesë" : "Brenda afatit", overdue, kind: overdue ? "overdue" : "current" };
}
