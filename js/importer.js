// Importar varias tareas pegando una tabla (por ejemplo, la que arma Claude en otro chat).
// Columnas, en este orden: Título | Categoría | Responsable | Repetición | Fecha | Notas
// Acepta tablas Markdown (con | al principio y al final), texto separado por | o por tabulaciones
// (lo que se copia de una planilla). La fila de títulos y la de guiones se ignoran.

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const UNITS = { dia: "day", dias: "day", semana: "week", semanas: "week", mes: "month", meses: "month", ano: "year", anos: "year" };

// "una vez" | "cada 30 días" | "cada 6 meses" | "fija cada 1 mes" | "el 10 de cada mes" | "anual"
export function parseRecurrence(text, dueDate) {
  const t = norm(text);
  if (!t || /^(una( sola)? vez|unica|no|nunca|-)$/.test(t)) return { type: "once" };
  const fixedDay = t.match(/^(?:el )?(?:dia )?(\d{1,2}) de cada mes$/);
  if (fixedDay) return { type: "fixed", every: 1, unit: "month", anchorDay: Number(fixedDay[1]) };
  let type = "interval";
  let rest = t;
  if (/^(fija|fijo|fecha fija)\b/.test(rest)) {
    type = "fixed";
    rest = rest.replace(/^(fecha fija|fija|fijo)[,:]?\s*/, "");
  }
  rest = rest.replace(/\s*\(?desde que se hizo\)?$/, "");
  const named = { diario: [1, "day"], semanal: [1, "week"], mensual: [1, "month"], anual: [12, "month"], "cada ano": [12, "month"] };
  let every, unit;
  if (named[rest]) [every, unit] = named[rest];
  else {
    const m = rest.match(/^cada (\d+ )?([a-z]+)$/);
    if (!m || !UNITS[m[2]]) return null;
    every = m[1] ? Number(m[1]) : 1;
    unit = UNITS[m[2]];
    if (unit === "year") [every, unit] = [every * 12, "month"];
  }
  if (!(every >= 1 && every <= 365)) return null;
  const r = { type, every, unit };
  if (type === "fixed" && unit === "month" && dueDate) r.anchorDay = Number(dueDate.slice(8));
  return r;
}

// "2026-12-20" | "20/12/2026" | "20/12" (año actual) → "AAAA-MM-DD"
export function parseDate(text, today) {
  const t = String(text || "").trim();
  if (!t) return today;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return fmt(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
  if (m) {
    let y = m[3] ? +m[3] : +today.slice(0, 4);
    if (y < 100) y += 2000;
    return fmt(y, +m[2], +m[1]);
  }
  if (norm(t) === "hoy") return today;
  return null;
}

function fmt(y, mo, d) {
  const date = new Date(y, mo - 1, d);
  if (date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function splitRow(line) {
  if (line.includes("\t")) return line.split("\t").map((c) => c.trim());
  let l = line.trim();
  if (l.startsWith("|")) l = l.slice(1);
  if (l.endsWith("|")) l = l.slice(0, -1);
  return l.split("|").map((c) => c.trim());
}

// Devuelve [{ line, task?, errors: [], warnings: [] }] para mostrar una vista previa.
export function parseTasks(text, { categories, members, today }) {
  const rows = [];
  const lines = String(text || "").split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const cells = splitRow(line);
    if (cells.every((c) => /^:?-{2,}:?$/.test(c) || c === "")) return; // separador de tabla
    if (norm(cells[0]).replace(/[*_]/g, "") === "titulo") return; // fila de títulos
    const [title, cat, who, rep, date, ...notes] = cells.map((c) => c.replace(/\*\*/g, "").trim());
    const r = { line: i + 1, errors: [], warnings: [] };
    if (!title) r.errors.push("Falta el título");

    let category = categories.find((c) => norm(c) === norm(cat));
    if (!category) {
      category = categories[0];
      if (cat) r.warnings.push(`Categoría "${cat}" desconocida: va a ${category}`);
    }

    let assignee = null;
    const w = norm(who);
    if (w && !["sin asignar", "nadie", "-", "cualquiera", "ninguno"].includes(w)) {
      const m = members.find((x) => norm(x.email) === w || norm(x.name) === w || norm(x.name).split(" ")[0] === w);
      if (m) assignee = m.email;
      else r.warnings.push(`Responsable "${who}" desconocido: queda sin asignar`);
    }

    const dueDate = parseDate(date, today);
    if (!dueDate) r.errors.push(`Fecha "${date}" no válida (usá 20/12/2026)`);
    const recurrence = parseRecurrence(rep, dueDate);
    if (!recurrence) r.errors.push(`Repetición "${rep}" no entendida (ej.: una vez, cada 6 meses, el 10 de cada mes)`);

    if (!r.errors.length) {
      r.task = {
        title: title.slice(0, 80),
        category,
        assignee,
        dueDate,
        time: null,
        notes: notes.join(" | ").slice(0, 500),
        recurrence,
        archived: false,
      };
    }
    rows.push(r);
  });
  return rows;
}

// Texto para copiar y pegarle a Claude en cualquier chat.
export function promptForClaude(categories, members) {
  return `Armame una tabla Markdown con estas columnas exactas, en este orden:
| Título | Categoría | Responsable | Repetición | Fecha | Notas |

Reglas:
- Categoría: una de ${categories.join(", ")}.
- Responsable: ${members.map((m) => m.name).join(", ")} o "sin asignar".
- Repetición: "una vez", "cada N días/semanas/meses" (cuenta desde que se hizo), "el N de cada mes" o "fija cada N meses" (fecha fija).
- Fecha: la primera vez que hay que hacerla, en formato DD/MM/AAAA.
- Notas: opcional.
Solo la tabla, sin texto antes ni después.

Las tareas son: `;
}
