export function birthDateError(value: string, today = new Date().toISOString().slice(0, 10)): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Shkruaj një datëlindje të vlefshme.";
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || value < "1900-01-01")
    return "Shkruaj një datëlindje të vlefshme, nga viti 1900 e tutje.";
  if (value > today) return "Datëlindja nuk mund të jetë në të ardhmen.";
  return null;
}
