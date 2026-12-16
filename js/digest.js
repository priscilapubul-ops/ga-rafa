// Armado del resumen diario (lo usa el envío automático de GitHub Actions; se prueba con node).

// A cada integrante le tocan sus tareas asignadas y las que no tienen responsable.
// Devuelve { email: { title, body, count } } solo para quien tiene algo pendiente.
export function buildDigests(tasks, members, today) {
  const open = tasks.filter((t) => !t.archived && t.dueDate && t.dueDate <= today);
  const out = {};
  for (const m of members) {
    const mine = open.filter((t) => !t.assignee || t.assignee === m.email);
    if (!mine.length) continue;
    const late = mine.filter((t) => t.dueDate < today).map((t) => t.title);
    const now = mine.filter((t) => t.dueDate === today).map((t) => t.title);
    const parts = [];
    if (now.length) parts.push(`Hoy: ${list(now)}.`);
    if (late.length) parts.push(`Vencidas: ${list(late)}.`);
    const n = mine.length;
    out[m.email] = {
      title: now.length
        ? `Hoy tenés ${now.length} tarea${now.length === 1 ? "" : "s"}${late.length ? ` y ${late.length} vencida${late.length === 1 ? "" : "s"}` : ""}`
        : `Tenés ${late.length} tarea${late.length === 1 ? "" : "s"} vencida${late.length === 1 ? "" : "s"}`,
      body: parts.join(" "),
      count: n,
      taskIds: mine.map((t) => t.id).filter(Boolean),
    };
  }
  return out;
}

function list(titles) {
  const max = 4;
  const shown = titles.slice(0, max).join(", ");
  return titles.length > max ? `${shown} y ${titles.length - max} más` : shown;
}

// Fecha y hora de Buenos Aires, sin depender de la zona horaria del servidor.
export function localNow(date = new Date(), timeZone = "America/Argentina/Buenos_Aires") {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return { today: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

// Se envía en la primera corrida a partir de la hora elegida, una sola vez por día.
export function shouldSend({ hour, today }, digestHour, lastDigestDate) {
  return hour >= digestHour && lastDigestDate !== today;
}
