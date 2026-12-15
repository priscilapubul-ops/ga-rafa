// Fechas como texto "AAAA-MM-DD" para no tener problemas de zona horaria.

export function todayStr(d = new Date()) {
  return toStr(d);
}

export function toStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parse(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Suma n unidades ("day" | "week" | "month") a una fecha "AAAA-MM-DD".
// Para meses, anchorDay mantiene el día original (ej. 31 → 28/29/30 según el mes).
export function addUnits(s, n, unit, anchorDay) {
  const d = parse(s);
  if (unit === "day") d.setDate(d.getDate() + n);
  else if (unit === "week") d.setDate(d.getDate() + 7 * n);
  else if (unit === "month") {
    const day = anchorDay || d.getDate();
    const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, lastDay));
    return toStr(target);
  } else throw new Error("Unidad desconocida: " + unit);
  return toStr(d);
}

export function daysBetween(a, b) {
  return Math.round((parse(b) - parse(a)) / 86400000);
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// "Hoy", "Mañana", "Ayer", "Hace 3 días", o "12 ene".
export function friendly(s, today = todayStr()) {
  if (!s) return "";
  const diff = daysBetween(today, s);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff === -1) return "Ayer";
  if (diff < 0 && diff > -8) return `Hace ${-diff} días`;
  if (diff > 0 && diff < 7) return `En ${diff} días`;
  const d = parse(s);
  const year = d.getFullYear() !== parse(today).getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}
