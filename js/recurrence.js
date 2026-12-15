import { addUnits, todayStr } from "./dates.js";

// Tipos de repetición de una tarea:
//   once      → una sola vez
//   interval  → cada N unidades desde que se hizo (ej. antipulgas cada 30 días)
//   fixed     → cada N unidades en fechas fijas (ej. el 10 de cada mes)
// recurrence = { type, every: N, unit: "day"|"week"|"month", anchorDay? }

// Devuelve la próxima fecha después de marcar la tarea como hecha,
// o null si la tarea no se repite.
export function nextDueAfterDone(task, doneDate = todayStr()) {
  const r = task.recurrence || { type: "once" };
  if (r.type === "once") return null;
  const every = Math.max(1, Number(r.every) || 1);
  if (r.type === "interval") {
    return addUnits(doneDate, every, r.unit, r.unit === "month" ? parseInt(doneDate.slice(8), 10) : undefined);
  }
  if (r.type === "fixed") {
    const anchor = r.anchorDay || parseInt(task.dueDate.slice(8), 10);
    let next = addUnits(task.dueDate, every, r.unit, anchor);
    // Si estaba muy atrasada, saltar hasta la próxima fecha futura.
    while (next <= doneDate) next = addUnits(next, every, r.unit, anchor);
    return next;
  }
  throw new Error("Tipo de repetición desconocido: " + r.type);
}

const UNIT_LABEL = {
  day: ["día", "días"],
  week: ["semana", "semanas"],
  month: ["mes", "meses"],
};

export function describe(task) {
  const r = task.recurrence || { type: "once" };
  if (r.type === "once") return "Una sola vez";
  const n = Number(r.every) || 1;
  const unit = UNIT_LABEL[r.unit][n === 1 ? 0 : 1];
  const base = n === 1 ? `Cada ${unit}` : `Cada ${n} ${unit}`;
  if (r.type === "interval") return `${base} desde que se hizo`;
  if (r.unit === "month" && task.dueDate) {
    return `${base}, el día ${r.anchorDay || parseInt(task.dueDate.slice(8), 10)}`;
  }
  return `${base}, fecha fija`;
}
