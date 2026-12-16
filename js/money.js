// Cálculos de gastos, sin interfaz (se pueden probar con node --test).
// Los montos se guardan en pesos con hasta 2 decimales.

const round2 = (n) => Math.round(n * 100) / 100;

// Porcentajes por integrante. Si no hay configuración, 50/50.
export function percentages(settings, emails) {
  const p = settings?.shares;
  if (p && emails.every((e) => typeof p[e] === "number")) return p;
  return Object.fromEntries(emails.map((e) => [e, 100 / emails.length]));
}

// Cuánto le toca a cada uno de un gasto.
//   mode "proportional": según el porcentaje de ingresos
//   mode "equal": partes iguales
//   mode "exact": montos cargados a mano (exact = { email: monto })
//   mode "full": todo para un solo integrante (fullTo = email)
// El último integrante absorbe el redondeo para que la suma dé exacto.
export function computeShares(amount, split, emails, settings) {
  const mode = split?.mode || "proportional";
  let raw;
  if (mode === "exact") raw = Object.fromEntries(emails.map((e) => [e, Number(split.exact?.[e]) || 0]));
  else if (mode === "full") raw = Object.fromEntries(emails.map((e) => [e, e === split.fullTo ? amount : 0]));
  else {
    const pct = mode === "equal" ? Object.fromEntries(emails.map((e) => [e, 100 / emails.length])) : percentages(settings, emails);
    raw = Object.fromEntries(emails.map((e) => [e, (amount * pct[e]) / 100]));
  }
  const out = {};
  let acc = 0;
  emails.forEach((e, i) => {
    if (i === emails.length - 1) out[e] = round2(amount - acc);
    else {
      out[e] = round2(raw[e]);
      acc += out[e];
    }
  });
  return out;
}

// Saldo neto de cada uno: positivo = le deben, negativo = debe.
// Un gasto suma lo que pagó y resta su parte. Un pago entre los dos (kind "payment")
// suma al que pagó y resta al que recibió.
export function balances(expenses, emails) {
  const net = Object.fromEntries(emails.map((e) => [e, 0]));
  for (const x of expenses) {
    if (x.kind === "payment") {
      net[x.paidBy] = (net[x.paidBy] || 0) + x.amount;
      net[x.paidTo] = (net[x.paidTo] || 0) - x.amount;
    } else {
      net[x.paidBy] = (net[x.paidBy] || 0) + x.amount;
      for (const [e, share] of Object.entries(x.shares || {})) net[e] = (net[e] || 0) - share;
    }
  }
  for (const e in net) net[e] = round2(net[e]);
  return net;
}

// Para dos personas: { from, to, amount } o null si están a mano.
export function whoOwes(net) {
  const entries = Object.entries(net).sort((a, b) => a[1] - b[1]);
  const [debtor, amount] = entries[0];
  const creditor = entries[entries.length - 1][0];
  if (Math.abs(amount) < 0.01) return null;
  return { from: debtor, to: creditor, amount: round2(-amount) };
}

// Resumen de un mes "AAAA-MM": total, por categoría y cuánto pagó y le tocó a cada uno.
export function monthSummary(expenses, month, emails) {
  const list = expenses.filter((x) => x.kind !== "payment" && x.date?.startsWith(month));
  const byCategory = {};
  const paid = Object.fromEntries(emails.map((e) => [e, 0]));
  const share = Object.fromEntries(emails.map((e) => [e, 0]));
  let total = 0;
  for (const x of list) {
    total += x.amount;
    byCategory[x.category] = (byCategory[x.category] || 0) + x.amount;
    paid[x.paidBy] = (paid[x.paidBy] || 0) + x.amount;
    for (const [e, s] of Object.entries(x.shares || {})) share[e] = (share[e] || 0) + s;
  }
  const r = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round2(v)]));
  return { total: round2(total), byCategory: r(byCategory), paid: r(paid), share: r(share), count: list.length };
}

// Gastos fijos activos que todavía no se cargaron en el mes.
export function pendingRecurring(recurring, expenses, month) {
  const done = new Set(expenses.filter((x) => x.month === month && x.recurringId).map((x) => x.recurringId));
  return recurring.filter((r) => r.active !== false && (!r.startMonth || r.startMonth <= month) && !done.has(r.id));
}

const fmt = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });
export const money = (n) => fmt.format(n || 0);

// Compara dos resúmenes mensuales por categoría.
// Devuelve { rows: [{ category, current, previous, change }], totalChange }
// change: variación en % (null si el mes anterior no tuvo gastos en esa categoría).
export function compareMonths(current, previous) {
  const cats = new Set([...Object.keys(current.byCategory), ...Object.keys(previous.byCategory)]);
  const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
  const rows = [...cats]
    .map((category) => {
      const c = current.byCategory[category] || 0;
      const p = previous.byCategory[category] || 0;
      return { category, current: c, previous: p, change: pct(c, p) };
    })
    .sort((a, b) => b.current - a.current || b.previous - a.previous);
  return { rows, totalChange: pct(current.total, previous.total) };
}
