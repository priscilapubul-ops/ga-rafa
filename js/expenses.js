// Pantalla de Gastos: saldo, gastos fijos por confirmar, resumen del mes y movimientos.
import { store } from "./store.js";
import { expenseCategories } from "./config.js";
import { members, emails, memberName } from "./members.js";
import { todayStr, friendly } from "./dates.js";
import { computeShares, balances, whoOwes, monthSummary, pendingRecurring, percentages, money, compareMonths } from "./money.js";
import { esc, toast, openModal, catIcon, catLabel, catOption } from "./ui.js";
import { receiptField, removeReceipts, showReceipt } from "./receipts.js";

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

export const data = { expenses: [], recurring: [], settings: null };
let month = todayStr().slice(0, 7);

const monthLabel = (m) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
function shiftMonth(m, n) {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function pctLabel() {
  const p = percentages(data.settings, emails);
  return emails.map((e) => Math.round(p[e])).join("/");
}

function memberOptions(selected) {
  return members.map((m) => `<option value="${esc(m.email)}" ${m.email === selected ? "selected" : ""}>${esc(m.name)}</option>`).join("");
}

function categoryOptions(selected) {
  return expenseCategories.map((c) => catOption(c, selected)).join("");
}

// Nombre en segunda persona cuando es quien está usando la app.
// "pagaste vos" si fue quien usa la app, si no "pagó Eze".
const paidText = (email) => (email === store.user.email ? "pagaste vos" : `pagó ${memberName(email)}`);

function balanceText(owe) {
  if (!owe) return "Están a mano 🎉";
  if (owe.from === store.user.email) return `Le debés ${money(owe.amount)} a ${esc(memberName(owe.to))}`;
  if (owe.to === store.user.email) return `${esc(memberName(owe.from))} te debe ${money(owe.amount)}`;
  return `${esc(memberName(owe.from))} le debe ${money(owe.amount)} a ${esc(memberName(owe.to))}`;
}

export function viewGastos($view, rerender) {
  const owe = whoOwes(balances(data.expenses, emails));
  const pending = pendingRecurring(data.recurring, data.expenses, month);
  const sum = monthSummary(data.expenses, month, emails);
  const moves = data.expenses
    .filter((x) => x.month === month || x.date?.startsWith(month))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));
  const prevMonth = shiftMonth(month, -1);
  const prev = monthSummary(data.expenses, prevMonth, emails);
  const cmp = compareMonths(sum, prev);
  const maxCat = Math.max(1, ...cmp.rows.flatMap((r) => [r.current, r.previous]));
  const changeChip = (ch, cur) =>
    ch === null
      ? cur > 0 ? `<span class="delta new">nuevo</span>` : ""
      : `<span class="delta ${ch > 0 ? "up" : ch < 0 ? "down" : ""}">${ch > 0 ? "▲" : ch < 0 ? "▼" : "="} ${Math.abs(ch)}%</span>`;

  $view.innerHTML = `
    <div class="card balance">
      <div class="balance-text">${balanceText(owe)}</div>
      ${owe ? `<button class="btn" id="settle">Saldar</button>` : ""}
    </div>

    <div class="month-nav">
      <button class="chip" id="prev" aria-label="Mes anterior">‹</button>
      <strong>${monthLabel(month)}</strong>
      <button class="chip" id="next" aria-label="Mes siguiente">›</button>
    </div>

    ${
      pending.length
        ? `<h2>Gastos fijos por confirmar <span class="count">${pending.length}</span></h2>
           <ul class="list">${pending
             .map(
               (r) => `<li class="card pending" data-rec="${esc(r.id)}">
                 <div class="pending-title">${esc(r.desc)} <small>· ${catLabel(r.category)}</small></div>
                 <div class="pending-row">
                   <input type="number" inputmode="decimal" min="0" step="0.01" value="${esc(r.lastAmount ?? "")}" aria-label="Monto de ${esc(r.desc)}">
                   <select aria-label="Quién pagó">${memberOptions(r.paidBy || store.user.email)}</select>
                   <button class="btn" data-confirm="${esc(r.id)}">Confirmar</button>
                 </div>
               </li>`
             )
             .join("")}</ul>`
        : ""
    }

    <h2>Resumen del mes</h2>
    <div class="card">
      <div class="total">${money(sum.total)} <small>en ${sum.count} gasto${sum.count === 1 ? "" : "s"}</small> ${prev.total ? changeChip(cmp.totalChange, sum.total) : ""}</div>
      ${
        cmp.rows.length
          ? `<div class="legend"><span><i class="cur"></i>${monthLabel(month).split(" ")[0]}</span><span><i class="prev"></i>${monthLabel(prevMonth).split(" ")[0]}</span></div>
             ${cmp.rows
               .map(
                 (r) => `<div class="cmp-row">
                   <div class="cmp-head"><span>${catLabel(r.category)}</span><span><strong>${money(r.current)}</strong> ${changeChip(r.change, r.current)}</span></div>
                   <span class="bar"><i style="width:${(r.current / maxCat) * 100}%"></i></span>
                   <span class="bar prev" title="${esc(monthLabel(prevMonth))}: ${money(r.previous)}"><i style="width:${(r.previous / maxCat) * 100}%"></i></span>
                 </div>`
               )
               .join("")}`
          : ""
      }
      ${
        sum.count
          ? `<p class="small">${members
              .map((m) => `${esc(m.name)} pagó ${money(sum.paid[m.email])} y le tocaba ${money(sum.share[m.email])}`)
              .join(".<br>")}.</p>`
          : `<p class="empty">Sin gastos este mes.</p>`
      }
    </div>

    <h2>Movimientos</h2>
    ${
      moves.length
        ? `<ul class="list">${moves
            .map((x) =>
              x.kind === "payment"
                ? `<li class="card move payment" data-exp="${esc(x.id)}"><div class="move-main"><div class="task-title">Pago de ${esc(memberName(x.paidBy))} a ${esc(memberName(x.paidTo))}${x.receiptIds?.length ? " 📎" : ""}</div><div class="task-meta">${esc(friendly(x.date))}</div></div><span class="amount">${money(x.amount)}</span></li>`
                : `<li class="card move" data-exp="${esc(x.id)}"><span class="cat-ico" data-cat="${esc(x.category)}" aria-hidden="true">${catIcon(x.category)}</span><div class="move-main"><div class="task-title">${esc(x.desc)}${x.recurringId ? " ↻" : ""}${x.receiptIds?.length ? " 📎" : ""}</div><div class="task-meta">${esc(x.category)} · ${esc(paidText(x.paidBy))} · ${esc(friendly(x.date))}</div></div><span class="amount">${money(x.amount)}</span></li>`
            )
            .join("")}</ul>`
        : `<p class="empty">No hay movimientos en ${monthLabel(month).toLowerCase()}.</p>`
    }

    <button class="btn secondary wide" id="fixed">Administrar gastos fijos</button>
    <button class="fab" id="add">+ Gasto</button>`;

  $view.querySelector("#prev").onclick = () => { month = shiftMonth(month, -1); rerender(); };
  $view.querySelector("#next").onclick = () => { month = shiftMonth(month, 1); rerender(); };
  $view.querySelector("#settle")?.addEventListener("click", () => settle(owe));
  $view.querySelector("#add").onclick = () => editExpense();
  $view.querySelector("#fixed").onclick = () => listRecurring();
  $view.querySelectorAll("[data-exp]").forEach((el) =>
    el.addEventListener("click", () => {
      const x = data.expenses.find((e) => e.id === el.dataset.exp);
      if (x) x.kind === "payment" ? showPayment(x) : editExpense(x);
    })
  );
  $view.querySelectorAll("[data-confirm]").forEach((b) =>
    b.addEventListener("click", async () => {
      const r = data.recurring.find((x) => x.id === b.dataset.confirm);
      const row = b.closest(".pending");
      const amount = Number(row.querySelector("input").value);
      if (!(amount > 0)) return toast("Poné el monto de este mes");
      const paidBy = row.querySelector("select").value;
      b.disabled = true;
      await confirmRecurring(r, amount, paidBy);
    })
  );
}

async function confirmRecurring(r, amount, paidBy) {
  const today = todayStr();
  const date = today.startsWith(month) ? today : `${month}-01`;
  const split = { mode: r.splitMode || "proportional" };
  try {
    await store.save("expenses", {
      desc: r.desc,
      amount,
      date,
      month,
      category: r.category,
      paidBy,
      split,
      shares: computeShares(amount, split, emails, data.settings),
      recurringId: r.id,
    });
    await store.save("recurring", { id: r.id, lastAmount: amount, paidBy });
    toast(`${r.desc}: ${money(amount)} cargado`);
  } catch (err) {
    console.error(err);
    toast("No se pudo guardar. Probá de nuevo.");
  }
}

// ---------- alta y edición de un gasto ----------
function splitFields(split = {}) {
  const mode = split.mode || "proportional";
  const opt = (v, label) => `<option value="${v}" ${mode === v ? "selected" : ""}>${label}</option>`;
  return `
    <label>División<select name="mode">
      ${opt("proportional", `Proporcional al ingreso (${pctLabel()})`)}
      ${opt("equal", "Mitad y mitad")}
      ${opt("exact", "Montos exactos")}
      ${opt("full", "Todo para una persona")}
    </select></label>
    <div class="two" id="exact" hidden>
      ${members
        .map((m) => `<label>${esc(m.name)}<input type="number" inputmode="decimal" min="0" step="0.01" name="exact-${esc(m.email)}" value="${esc(split.exact?.[m.email] ?? "")}"></label>`)
        .join("")}
    </div>
    <label id="full" hidden>Le corresponde a<select name="fullTo">${memberOptions(split.fullTo || store.user.email)}</select></label>`;
}

function bindSplit(form) {
  const sync = () => {
    form.querySelector("#exact").hidden = form.mode.value !== "exact";
    form.querySelector("#full").hidden = form.mode.value !== "full";
  };
  form.mode.addEventListener("change", sync);
  sync();
}

function readSplit(form) {
  const mode = form.mode.value;
  if (mode === "exact") return { mode, exact: Object.fromEntries(emails.map((e) => [e, Number(form[`exact-${e}`].value) || 0])) };
  if (mode === "full") return { mode, fullTo: form.fullTo.value };
  return { mode };
}

function editExpense(x = null) {
  openModal(
    `<form class="sheet" id="ef">
      <h2>${x ? "Editar gasto" : "Nuevo gasto"}</h2>
      <label>Descripción<input name="desc" required maxlength="80" value="${esc(x?.desc)}" placeholder="Ej.: Alimento perros"></label>
      <div class="two">
        <label>Monto ($)<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required value="${esc(x?.amount ?? "")}"></label>
        <label>Fecha<input name="date" type="date" required value="${esc(x?.date || todayStr())}"></label>
      </div>
      <div class="two">
        <label>Categoría<select name="category">${categoryOptions(x?.category || expenseCategories[0])}</select></label>
        <label>Pagó<select name="paidBy">${memberOptions(x?.paidBy || store.user.email)}</select></label>
      </div>
      ${x?.items?.length ? `<p class="small">Productos: ${esc(x.items.join(", "))}</p>` : ""}
      ${splitFields(x?.split)}
      <label>Comprobantes</label>
      <div id="receipts"></div>
      <div class="row">
        <button class="btn" type="submit">Guardar</button>
        ${x ? `<button class="btn danger" type="button" id="del">Eliminar</button>` : ""}
        <button class="btn secondary" type="button" data-close>Cancelar</button>
      </div>
    </form>`,
    (m) => {
      const form = m.querySelector("#ef");
      bindSplit(form);
      const receipts = receiptField(m.querySelector("#receipts"), x?.receiptIds);
      m.querySelector("#del")?.addEventListener("click", (e) => confirmDelete(e.currentTarget, x, m));
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const amount = Number(form.amount.value);
        const split = readSplit(form);
        if (split.mode === "exact") {
          const sum = Object.values(split.exact).reduce((a, b) => a + b, 0);
          if (Math.abs(sum - amount) > 0.009) return toast(`Los montos suman ${money(sum)} y el gasto es ${money(amount)}`);
        }
        const item = {
          desc: form.desc.value.trim(),
          amount,
          date: form.date.value,
          month: form.date.value.slice(0, 7),
          category: form.category.value,
          paidBy: form.paidBy.value,
          split,
          shares: computeShares(amount, split, emails, data.settings),
        };
        if (x) item.id = x.id;
        const btn = form.querySelector("button[type=submit]");
        btn.disabled = true;
        try {
          const id = await store.save("expenses", item);
          if (receipts.changed) await store.save("expenses", { id, receiptIds: await receipts.commit(id) });
          m.close();
          toast(x ? "Gasto actualizado" : "Gasto cargado");
        } catch (err) {
          console.error(err);
          btn.disabled = false;
          toast("No se pudo guardar. Probá de nuevo.");
        }
      });
    }
  );
}

async function confirmDelete(btn, x, m) {
  if (!btn.dataset.sure) {
    btn.dataset.sure = "1";
    btn.textContent = "¿Seguro? Tocá de nuevo";
    return;
  }
  await removeReceipts(x.receiptIds);
  await store.remove("expenses", x.id);
  m.close();
  toast("Eliminado");
}

// ---------- saldar ----------
function settle(owe) {
  openModal(
    `<form class="sheet" id="sf">
      <h2>Saldar</h2>
      <p>Registrá un pago de <strong>${esc(memberName(owe.from))}</strong> a <strong>${esc(memberName(owe.to))}</strong>. Podés cambiar el monto si es un pago parcial.</p>
      <div class="two">
        <label>Monto ($)<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required value="${owe.amount}"></label>
        <label>Fecha<input name="date" type="date" required value="${todayStr()}"></label>
      </div>
      <label>Comprobante de la transferencia (opcional)</label>
      <div id="receipts"></div>
      <div class="row">
        <button class="btn" type="submit">Registrar pago</button>
        <button class="btn secondary" type="button" data-close>Cancelar</button>
      </div>
    </form>`,
    (m) => {
      const form = m.querySelector("#sf");
      const receipts = receiptField(m.querySelector("#receipts"));
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        form.querySelector("button[type=submit]").disabled = true;
        const id = await store.save("expenses", {
          kind: "payment",
          desc: "Pago",
          amount: Number(form.amount.value),
          date: form.date.value,
          month: form.date.value.slice(0, 7),
          paidBy: owe.from,
          paidTo: owe.to,
        });
        if (receipts.changed) await store.save("expenses", { id, receiptIds: await receipts.commit(id) });
        m.close();
        toast("Pago registrado");
      });
    }
  );
}

function showPayment(x) {
  openModal(
    `<div class="sheet">
      <h2>Pago de ${esc(memberName(x.paidBy))} a ${esc(memberName(x.paidTo))}</h2>
      <p>${money(x.amount)} · ${esc(friendly(x.date))}</p>
      ${(x.receiptIds || []).map((id) => `<button class="receipt" data-open="${esc(id)}">📎 Ver comprobante</button>`).join("")}
      <div class="row">
        <button class="btn danger" id="del">Eliminar</button>
        <button class="btn secondary" data-close>Cerrar</button>
      </div>
    </div>`,
    (m) => {
      m.querySelector("#del").addEventListener("click", (e) => confirmDelete(e.currentTarget, x, m));
      m.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => showReceipt(b.dataset.open)));
    }
  );
}

// ---------- gastos fijos ----------
function listRecurring() {
  const list = [...data.recurring].sort((a, b) => (a.desc || "").localeCompare(b.desc || ""));
  openModal(
    `<div class="sheet">
      <h2>Gastos fijos</h2>
      <p class="small">Cada mes aparecen en Gastos para confirmar el monto. Se sugiere el último monto cargado.</p>
      ${
        list.length
          ? `<ul class="list">${list
              .map(
                (r) => `<li class="card move ${r.active === false ? "off" : ""}" data-r="${esc(r.id)}">
                  <div class="move-main"><div class="task-title">${esc(r.desc)}${r.active === false ? " (pausado)" : ""}</div>
                  <div class="task-meta">${catLabel(r.category)} · suele pagar ${esc(memberName(r.paidBy))}</div></div>
                  <span class="amount">${money(r.lastAmount)}</span></li>`
              )
              .join("")}</ul>`
          : `<p class="empty">Todavía no hay gastos fijos. Por ejemplo: luz, expensas, prepaga.</p>`
      }
      <div class="row">
        <button class="btn" id="new">+ Nuevo gasto fijo</button>
        <button class="btn secondary" data-close>Cerrar</button>
      </div>
    </div>`,
    (m) => {
      m.querySelector("#new").onclick = () => editRecurring();
      m.querySelectorAll("[data-r]").forEach((el) =>
        el.addEventListener("click", () => editRecurring(data.recurring.find((r) => r.id === el.dataset.r)))
      );
    }
  );
}

function editRecurring(r = null) {
  const mode = r?.splitMode || "proportional";
  openModal(
    `<form class="sheet" id="rf">
      <h2>${r ? "Editar gasto fijo" : "Nuevo gasto fijo"}</h2>
      <label>Descripción<input name="desc" required maxlength="80" value="${esc(r?.desc)}" placeholder="Ej.: Luz"></label>
      <div class="two">
        <label>Monto habitual ($)<input name="lastAmount" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(r?.lastAmount ?? "")}"></label>
        <label>Categoría<select name="category">${categoryOptions(r?.category || expenseCategories[0])}</select></label>
      </div>
      <div class="two">
        <label>Suele pagar<select name="paidBy">${memberOptions(r?.paidBy || store.user.email)}</select></label>
        <label>División<select name="splitMode">
          <option value="proportional" ${mode === "proportional" ? "selected" : ""}>Proporcional (${pctLabel()})</option>
          <option value="equal" ${mode === "equal" ? "selected" : ""}>Mitad y mitad</option>
        </select></label>
      </div>
      <label class="radio"><input type="checkbox" name="active" ${r?.active === false ? "" : "checked"}> Activo (se pide todos los meses)</label>
      <div class="row">
        <button class="btn" type="submit">Guardar</button>
        ${r ? `<button class="btn danger" type="button" id="del">Eliminar</button>` : ""}
        <button class="btn secondary" type="button" id="back">Volver</button>
      </div>
    </form>`,
    (m) => {
      const form = m.querySelector("#rf");
      m.querySelector("#back").onclick = () => listRecurring();
      m.querySelector("#del")?.addEventListener("click", async (e) => {
        const b = e.currentTarget;
        if (!b.dataset.sure) {
          b.dataset.sure = "1";
          b.textContent = "¿Seguro? Tocá de nuevo";
          return;
        }
        await store.remove("recurring", r.id);
        toast("Gasto fijo eliminado");
        listRecurring();
      });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const item = {
          desc: form.desc.value.trim(),
          lastAmount: Number(form.lastAmount.value) || 0,
          category: form.category.value,
          paidBy: form.paidBy.value,
          splitMode: form.splitMode.value,
          active: form.active.checked,
        };
        if (r) item.id = r.id;
        else item.startMonth = todayStr().slice(0, 7);
        await store.save("recurring", item);
        toast("Gasto fijo guardado");
        listRecurring();
      });
    }
  );
}

// ---------- configuración de la división ----------
export function splitSettingsCard() {
  if (members.length < 2) return "";
  const p = percentages(data.settings, emails);
  const first = Math.round(p[emails[0]]);
  return `
    <div class="card">
      <h2>División de gastos</h2>
      <p class="small">Porcentaje de los ingresos de cada uno. Se usa por defecto en cada gasto.</p>
      <input type="range" id="pct" min="0" max="100" step="1" value="${first}" aria-label="Porcentaje de ${esc(members[0].name)}">
      <p id="pct-label"></p>
      <button class="btn" id="pct-save">Guardar división</button>
    </div>`;
}

export function bindSplitSettings($view) {
  const range = $view.querySelector("#pct");
  if (!range) return;
  const label = $view.querySelector("#pct-label");
  const show = () => (label.textContent = `${members[0].name} ${range.value}% · ${members[1].name} ${100 - range.value}%`);
  range.addEventListener("input", show);
  show();
  $view.querySelector("#pct-save").addEventListener("click", async () => {
    const v = Number(range.value);
    await store.saveDoc("settings/main", { shares: { [emails[0]]: v, [emails[1]]: 100 - v } });
    toast("División guardada. Se aplica a los gastos nuevos.");
  });
}
