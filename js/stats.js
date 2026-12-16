// Reparto de tareas y rachas, a partir del registro "activity" (sin interfaz, se prueba con node).
import { addUnits, parse, toStr } from "./dates.js";

// Lunes de la semana de una fecha "AAAA-MM-DD".
export function weekStart(day) {
  const d = parse(day);
  const offset = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - offset);
  return toStr(d);
}

// Cuántas tareas hizo cada uno entre from y to (inclusive).
export function splitByMember(activity, emails, from, to) {
  const counts = Object.fromEntries(emails.map((e) => [e, 0]));
  for (const a of activity) {
    if (a.doneDate >= from && a.doneDate <= to && a.doneBy in counts) counts[a.doneBy]++;
  }
  const total = Object.values(counts).reduce((x, y) => x + y, 0);
  return { counts, total };
}

// Días seguidos con al menos una tarea hecha, contando hasta hoy
// (si hoy todavía no hizo nada, la racha sigue viva desde ayer).
export function streak(activity, email, today) {
  const days = new Set(activity.filter((a) => a.doneBy === email).map((a) => a.doneDate));
  let day = days.has(today) ? today : addUnits(today, -1, "day");
  let n = 0;
  while (days.has(day)) {
    n++;
    day = addUnits(day, -1, "day");
  }
  return n;
}
