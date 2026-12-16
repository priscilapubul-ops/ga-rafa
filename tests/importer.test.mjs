import test from "node:test";
import assert from "node:assert/strict";
import { parseTasks, parseRecurrence, parseDate } from "../js/importer.js";

const opts = {
  categories: ["Hogar", "Auto", "Tareas básicas", "Perros", "Bebé"],
  members: [
    { email: "p@x.com", name: "Priscila" },
    { email: "e@x.com", name: "Eze" },
  ],
  today: "2026-12-15",
};

test("tabla Markdown de Claude", () => {
  const text = `| Título | Categoría | Responsable | Repetición | Fecha | Notas |
|---|---|---|---|---|---|
| **Cambiar aceite** | Auto | Eze | una vez | 20/12/2026 | En el taller de la esquina |
| VTV | auto | eze | cada 1 año | 10/03/2027 | |
| Bañar perros | Perros | sin asignar | cada 2 semanas | 2026-12-18 | |
| Pagar patente | Auto | Priscila | el 10 de cada mes | 10/01/2027 | |`;
  const rows = parseTasks(text, opts);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((r) => r.errors), [[], [], [], []]);
  assert.deepEqual(rows[0].task, {
    title: "Cambiar aceite",
    category: "Auto",
    assignee: "e@x.com",
    dueDate: "2026-12-20",
    time: null,
    notes: "En el taller de la esquina",
    recurrence: { type: "once" },
    archived: false,
  });
  assert.deepEqual(rows[1].task.recurrence, { type: "interval", every: 12, unit: "month" });
  assert.equal(rows[2].task.assignee, null);
  assert.deepEqual(rows[3].task.recurrence, { type: "fixed", every: 1, unit: "month", anchorDay: 10 });
});

test("pegado desde una planilla (tabulaciones) y errores claros", () => {
  const rows = parseTasks("Rotar cubiertas\tAuto\tJuan\tcada tanto\t31/02/2027\t", opts);
  assert.equal(rows[0].task, undefined);
  assert.equal(rows[0].errors.length, 2);
  assert.match(rows[0].warnings[0], /Juan/);
});

test("repeticiones", () => {
  assert.deepEqual(parseRecurrence("Cada 30 días", "2026-12-15"), { type: "interval", every: 30, unit: "day" });
  assert.deepEqual(parseRecurrence("cada semana"), { type: "interval", every: 1, unit: "week" });
  assert.deepEqual(parseRecurrence("fija cada 6 meses", "2026-12-15"), { type: "fixed", every: 6, unit: "month", anchorDay: 15 });
  assert.deepEqual(parseRecurrence("anual"), { type: "interval", every: 12, unit: "month" });
  assert.deepEqual(parseRecurrence(""), { type: "once" });
  assert.equal(parseRecurrence("a veces"), null);
});

test("fechas", () => {
  assert.equal(parseDate("5/1", "2026-12-15"), "2026-01-05");
  assert.equal(parseDate("05/01/27", "2026-12-15"), "2027-01-05");
  assert.equal(parseDate("", "2026-12-15"), "2026-12-15");
  assert.equal(parseDate("30/02/2027", "2026-12-15"), null);
});
