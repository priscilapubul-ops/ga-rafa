import { store, demoMode } from "./store.js";
import { defaultCategories, demoMembers, pushConfig } from "./config.js";
import { members, setMembers, memberName } from "./members.js";
import { todayStr, friendly, daysBetween } from "./dates.js";
import { describe } from "./recurrence.js";
import { esc, toast, openModal, catIcon, catLabel, catOption } from "./ui.js";
import { parseTasks, promptForClaude } from "./importer.js";
import { viewCompras, shopping } from "./shopping.js";
import { weekStart, splitByMember, streak } from "./stats.js";
import { addUnits } from "./dates.js";
import { calendarEnabled, isConnected, initCalendar, requestToken, syncTask, deleteEvent, disconnect } from "./calendar.js";
import { viewGastos as renderGastos, data as money, splitSettingsCard, bindSplitSettings } from "./expenses.js";

const $view = document.getElementById("view");
const $modal = document.getElementById("modal");
const $tabbar = document.getElementById("tabbar");
const $who = document.getElementById("who");

let tasks = [];
let activity = [];
let unsubscribers = [];
const filters = { mine: false, overdue: false, category: "", showDone: false };

const byDue = (a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || (a.time || "").localeCompare(b.time || "");
const isOverdue = (t, today = todayStr()) => !t.archived && t.dueDate && t.dueDate < today;
const isMine = (t) => t.assignee === store.user.email;

// ---------- tarjetas de tarea ----------
function dueBadge(t) {
  if (t.archived) return `<span class="badge done">Hecha ${esc(friendly(t.lastDoneDate))}</span>`;
  if (!t.dueDate) return "";
  const diff = daysBetween(todayStr(), t.dueDate);
  const cls = diff < 0 ? "late" : diff === 0 ? "today" : "";
  return `<span class="badge ${cls}">${esc(friendly(t.dueDate))}${t.time ? " " + esc(t.time) : ""}</span>`;
}

function taskCard(t) {
  const who = t.assignee ? memberName(t.assignee) : "Sin asignar";
  return `
    <li class="card task" data-id="${esc(t.id)}">
      ${t.archived ? "" : `<button class="check" data-done="${esc(t.id)}" aria-label="Marcar como hecha"></button>`}
      <span class="cat-ico" data-cat="${esc(t.category)}" aria-hidden="true">${catIcon(t.category)}</span>
      <div class="task-main" data-open="${esc(t.id)}">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          <span class="cat">${esc(t.category)}</span> · <span>${esc(who)}</span>
          ${t.recurrence?.type !== "once" ? ` · <span class="rep">↻</span>` : ""}
        </div>
      </div>
      ${dueBadge(t)}
    </li>`;
}

function bindTaskList(root) {
  root.querySelectorAll("[data-done]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const t = tasks.find((x) => x.id === b.dataset.done);
      if (t) markDone(t, b);
    })
  );
  root.querySelectorAll("[data-open]").forEach((el) =>
    el.addEventListener("click", () => {
      const t = tasks.find((x) => x.id === el.dataset.open);
      if (t) showTask(t);
    })
  );
}

// Pasa la tarea al calendario "Hogar" (si corresponde) y guarda el resultado en la tarea.
async function syncCal(task, tokenPromise) {
  if (demoMode) return;
  try {
    const r = await syncTask(task, memberName(task.assignee), tokenPromise);
    if (r) await store.saveTask({ id: task.id, ...r });
  } catch (err) {
    console.error("Calendario", err);
    await store.saveTask({ id: task.id, calPending: true }).catch(() => {});
  }
}

async function syncPending(interactive) {
  const tok = requestToken(interactive); // antes de cualquier await: abre el popup si hace falta
  const pending = tasks.filter((t) => t.calPending);
  try {
    if (!(await tok)) return;
  } catch {
    return toast("No se pudo conectar con Google Calendar");
  }
  for (const t of pending) await syncCal(t, tok);
  toast(pending.length ? "Calendario actualizado" : "Google Calendar conectado");
}

async function markDone(t, btn, note = "") {
  const tok = requestToken();
  btn?.classList.add("checked");
  try {
    const patch = await store.completeTask(t, note);
    toast(patch.dueDate ? `¡Hecho! Próxima: ${friendly(patch.dueDate)}` : "¡Hecho!");
    syncCal({ ...t, ...patch }, tok);
  } catch (err) {
    console.error(err);
    btn?.classList.remove("checked");
    toast("No se pudo guardar. Probá de nuevo.");
  }
}

// ---------- pantallas ----------
function viewHoy() {
  const today = todayStr();
  const open = tasks.filter((t) => !t.archived && t.dueDate);
  const late = open.filter((t) => t.dueDate < today).sort(byDue);
  const now = open.filter((t) => t.dueDate === today).sort(byDue);
  const soon = open.filter((t) => t.dueDate > today && daysBetween(today, t.dueDate) <= 7).sort(byDue);
  const section = (title, list, empty, emoji) => `
    <h2>${title} ${list.length ? `<span class="count">${list.length}</span>` : ""}</h2>
    ${list.length ? `<ul class="list">${list.map(taskCard).join("")}</ul>` : `<p class="empty" data-emoji="${emoji}">${empty}</p>`}`;
  const doneToday = tasks.filter((t) => t.lastDoneDate === today).length;
  const total = doneToday + now.length;
  const pct = total ? doneToday / total : 1;
  const C = 2 * Math.PI * 26;
  const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const d = new Date();
  const progress = `
    <div class="card progress">
      <svg class="ring" viewBox="0 0 64 64" aria-hidden="true">
        <circle class="track" cx="32" cy="32" r="26"/>
        <circle class="fill" cx="32" cy="32" r="26" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/>
        <text x="32" y="37" text-anchor="middle">${Math.round(pct * 100)}%</text>
      </svg>
      <div>
        <div class="progress-title">${total ? (now.length ? `Hiciste ${doneToday} de ${total} tareas de hoy` : "¡Terminaste todo lo de hoy! 🎉") : "Hoy no hay nada programado 🌿"}</div>
        <div class="progress-sub">${late.length ? (late.length === 1 ? "Queda 1 vencida de días anteriores" : `Quedan ${late.length} vencidas de días anteriores`) : "Nada atrasado, ¡bien ahí!"}</div>
      </div>
    </div>`;
  const pendingCal = !demoMode && calendarEnabled() ? tasks.filter((t) => t.calPending).length : 0;
  $view.innerHTML = `
    <p class="hello">Hola, ${esc(store.user.name)} 👋</p>
    <p class="hello-sub">Hoy es ${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}</p>
    ${progress}
    ${
      pendingCal
        ? `<div class="card warn cal-banner"><span>${pendingCal} tarea${pendingCal === 1 ? "" : "s"} sin pasar al calendario</span>
           <button class="btn secondary" id="cal-sync">Sincronizar</button></div>`
        : ""
    }
    ${late.length ? section("Vencidas", late, "") : ""}
    ${section("Hoy", now, "Nada para hoy.", "☕")}
    ${section("Próximos 7 días", soon, "Nada en los próximos días.", "🌤️")}
    ${weekCard(today)}
    <div class="spacer"></div>
    <button class="fab" id="add">+ Nueva tarea</button>`;
  bindTaskList($view);
  $view.querySelector("#add").addEventListener("click", () => editTask());
  $view.querySelector("#cal-sync")?.addEventListener("click", () => syncPending(!isConnected()));
}

// Reparto de la semana y rachas de cada uno.
function weekCard(today) {
  if (members.length < 2) return "";
  const emails = members.map((m) => m.email);
  const from = weekStart(today);
  const week = splitByMember(activity, emails, from, addUnits(from, 6, "day"));
  const lastFrom = addUnits(from, -7, "day");
  const last = splitByMember(activity, emails, lastFrom, addUnits(lastFrom, 6, "day"));
  const streaks = members.map((m) => ({ name: m.name, n: streak(activity, m.email, today) })).filter((x) => x.n >= 2);
  return `
    <h2>Reparto de la semana</h2>
    <div class="card week">
      ${
        week.total
          ? `<div class="split-bar">${members
              .map((m, i) => (week.counts[m.email] ? `<span class="p${i}" style="flex:${week.counts[m.email]}"></span>` : ""))
              .join("")}</div>
             <div class="split-legend">${members
               .map((m, i) => `<span><i class="p${i}"></i>${esc(m.name)} <strong>${week.counts[m.email]}</strong> (${Math.round((week.counts[m.email] / week.total) * 100)}%)</span>`)
               .join("")}</div>`
          : `<p class="small">Todavía no hay tareas hechas esta semana. ¡A arrancar! 💪</p>`
      }
      ${streaks.length ? `<div class="streaks">${streaks.map((x) => `<span class="streak">🔥 ${esc(x.name)}: ${x.n} días seguidos</span>`).join("")}</div>` : ""}
      ${last.total ? `<p class="small">La semana pasada: ${members.map((m) => `${esc(m.name)} ${last.counts[m.email]}`).join(" · ")}</p>` : ""}
    </div>`;
}

function viewTareas() {
  const today = todayStr();
  let list = tasks.filter((t) => (filters.showDone ? t.archived : !t.archived));
  if (filters.mine) list = list.filter(isMine);
  if (filters.overdue) list = list.filter((t) => isOverdue(t, today));
  if (filters.category) list = list.filter((t) => t.category === filters.category);
  list.sort(filters.showDone ? (a, b) => (b.lastDoneDate || "").localeCompare(a.lastDoneDate || "") : byDue);

  const chip = (key, label) =>
    `<button class="chip ${filters[key] ? "on" : ""}" data-filter="${key}" aria-pressed="${!!filters[key]}">${label}</button>`;
  $view.innerHTML = `
    <div class="filters">
      ${chip("mine", "Mis tareas")}
      ${chip("overdue", "Vencidas")}
      ${chip("showDone", "Terminadas")}
      <select id="cat" aria-label="Categoría">
        <option value="">Todas las categorías</option>
        ${defaultCategories.map((c) => catOption(c, filters.category)).join("")}
      </select>
    </div>
    ${list.length ? `<ul class="list">${list.map(taskCard).join("")}</ul>` : `<p class="empty" data-emoji="🔍">No hay tareas con estos filtros.</p>`}
    <button class="btn secondary wide" id="import">Importar varias tareas</button>
    <button class="fab" id="add">+ Nueva tarea</button>`;
  $view.querySelector("#import").addEventListener("click", () => importTasks());
  $view.querySelectorAll("[data-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      filters[b.dataset.filter] = !filters[b.dataset.filter];
      render();
    })
  );
  $view.querySelector("#cat").addEventListener("change", (e) => {
    filters.category = e.target.value;
    render();
  });
  bindTaskList($view);
  $view.querySelector("#add").addEventListener("click", () => editTask());
}

function viewGastos() {
  renderGastos($view, render);
}

function viewConfig() {
  $view.innerHTML = `
    <div class="card">
      <h2>Tu cuenta</h2>
      <p>${esc(store.user.name)}<br><small>${esc(store.user.email)}</small></p>
      <button class="btn secondary" id="logout">Cerrar sesión</button>
    </div>
    ${
      !demoMode && calendarEnabled()
        ? `<div class="card">
             <h2>Google Calendar</h2>
             <p class="small">Las tareas asignadas aparecen en el calendario compartido "Hogar". Cada uno conecta su cuenta una vez en cada dispositivo.</p>
             ${
               isConnected()
                 ? `<p>✓ Conectado</p><button class="btn secondary" id="cal-off">Desconectar</button>`
                 : `<button class="btn" id="cal-on">Conectar Google Calendar</button>`
             }
           </div>`
        : ""
    }
    ${
      !demoMode && pushConfig.vapidKey
        ? `<div class="card">
             <h2>Avisos</h2>
             <p class="small">Un resumen por día con tus tareas de hoy, las sin asignar y las vencidas. Se activa en cada dispositivo.</p>
             ${
               localStorage.getItem("garafa-push") && window.Notification?.permission === "granted"
                 ? `<p>✓ Avisos activados en este dispositivo</p>`
                 : `<button class="btn" id="push-on">Activar avisos en este dispositivo</button>`
             }
             <label class="inline">Hora del resumen
               <select id="digest-hour">${Array.from({ length: 17 }, (_, i) => i + 6)
                 .map((h) => `<option value="${h}" ${h === (money.settings?.digestHour ?? 8) ? "selected" : ""}>${h}:00</option>`)
                 .join("")}</select>
             </label>
           </div>`
        : ""
    }
    ${splitSettingsCard()}
    <div class="card">
      <h2>Integrantes</h2>
      <ul class="plain">${members.map((m) => `<li>${esc(m.name)} <small>${esc(m.email)}</small></li>`).join("")}</ul>
      ${demoMode ? "" : `<button class="btn secondary" id="edit-members">Editar</button>`}
    </div>
    ${demoMode ? `<div class="card warn"><h2>Modo demo</h2><p>Los datos se guardan solo en este navegador. Cuando se configure Firebase, se van a sincronizar entre los dos.</p></div>` : ""}
    <p class="version">Ga-Rafa · etapa 2</p>`;
  bindSplitSettings($view);
  $view.querySelector("#cal-on")?.addEventListener("click", async () => {
    await syncPending(true);
    render();
  });
  $view.querySelector("#push-on")?.addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    try {
      await store.enablePush(pushConfig.vapidKey);
      toast("¡Avisos activados!");
    } catch (err) {
      console.error(err);
      toast(
        err.message === "denied"
          ? "Bloqueaste las notificaciones. Activalas desde la configuración del navegador."
          : err.message === "unsupported"
          ? "Este navegador no permite avisos. Probá desde la app instalada en Chrome."
          : "No se pudieron activar los avisos."
      );
    }
    render();
  });
  $view.querySelector("#digest-hour")?.addEventListener("change", async (e) => {
    await store.saveDoc("settings/main", { digestHour: Number(e.target.value) });
    toast(`El resumen va a llegar a las ${e.target.value}:00`);
  });
  $view.querySelector("#cal-off")?.addEventListener("click", () => {
    disconnect();
    render();
  });
  $view.querySelector("#edit-members")?.addEventListener("click", () => viewSetup(true));
  $view.querySelector("#logout").addEventListener("click", () => store.signOut());
}

// Primera vez: se cargan los dos integrantes (quedan guardados en Firebase, no en el código).
function viewSetup(editing = false) {
  $tabbar.hidden = !editing;
  const me = members.find((m) => m.email === store.user.email);
  const other = members.find((m) => m.email !== store.user.email);
  $view.innerHTML = `
    <form class="card sheet" id="setup">
      <h2>${editing ? "Integrantes del hogar" : "Configuremos el hogar"}</h2>
      ${editing ? "" : `<p>Es solo esta vez. Después tu pareja entra con su Gmail y ve todo lo mismo.</p>`}
      <label>Tu nombre<input name="me" required maxlength="30" value="${esc(me?.name || store.user.name)}"></label>
      <label>Nombre de tu pareja<input name="name" required maxlength="30" value="${esc(other?.name || "")}"></label>
      <label>Gmail de tu pareja<input name="email" type="email" required value="${esc(other?.email || "")}"></label>
      <p class="small">Tiene que ser el mismo Gmail que está en las reglas de Firebase.</p>
      <div class="row">
        <button class="btn" type="submit">Guardar</button>
        ${editing ? `<a class="btn secondary" href="#/config">Cancelar</a>` : ""}
      </div>
    </form>`;
  const form = $view.querySelector("#setup");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const list = [
      { email: store.user.email, name: form.me.value.trim() },
      { email: form.email.value.trim().toLowerCase(), name: form.name.value.trim() },
    ];
    if (list[1].email === list[0].email) return toast("Poné el Gmail de tu pareja, no el tuyo");
    try {
      await store.saveDoc("settings/members", { list });
      setMembers(list);
      store.user.name = list[0].name;
      $who.textContent = list[0].name;
      toast("¡Listo!");
      location.hash = editing ? "#/config" : "#/hoy";
      render();
    } catch (err) {
      console.error(err);
      toast("No se pudo guardar. Probá de nuevo.");
    }
  });
}

function viewLogin(error = "") {
  $tabbar.hidden = true;
  $who.textContent = "";
  $view.innerHTML = `
    <div class="login">
      <img src="icons/icon-192.png" alt="" width="96" height="96">
      <h2>Bienvenidos a Ga-Rafa</h2>
      <p>Tareas y gastos del hogar, compartidos.</p>
      ${error ? `<p class="error">${esc(error)}</p>` : ""}
      ${
        demoMode
          ? `<p class="small">Modo demo: elegí con quién entrar.</p>
             ${demoMembers.map((m) => `<button class="btn" data-demo="${esc(m.email)}">Entrar como ${esc(m.name)}</button>`).join("")}`
          : `<button class="btn" id="login">Entrar con Google</button>`
      }
    </div>`;
  $view.querySelector("#login")?.addEventListener("click", async () => {
    try {
      await store.signIn();
    } catch (err) {
      console.error(err);
      viewLogin("No se pudo entrar. Probá de nuevo.");
    }
  });
  $view.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => store.signIn(b.dataset.demo)));
}

// ---------- detalle de tarea ----------
async function showTask(t) {
  openModal(
    `<form method="dialog" class="sheet">
      <h2>${esc(t.title)}</h2>
      ${t.notes ? `<p class="notes">${esc(t.notes)}</p>` : ""}
      <dl class="facts">
        <dt>Categoría</dt><dd>${catLabel(t.category)}</dd>
        <dt>Responsable</dt><dd>${esc(t.assignee ? memberName(t.assignee) : "Sin asignar")}</dd>
        <dt>Repetición</dt><dd>${esc(describe(t))}</dd>
        ${t.archived ? "" : `<dt>Próxima</dt><dd>${esc(t.dueDate ? friendly(t.dueDate) : "Sin fecha")}${t.time ? " " + esc(t.time) : ""}</dd>`}
      </dl>
      ${
        t.archived
          ? ""
          : `<label>Nota al marcar (opcional)<input id="note" placeholder="Ej.: se usó la pipeta Bravecto"></label>
             <button class="btn" id="done" type="button">✓ Marcar como hecha</button>`
      }
      <h3>Historial</h3>
      <ul class="history" id="hist"><li class="empty">Cargando…</li></ul>
      <div class="row">
        <button class="btn secondary" id="edit" type="button">Editar</button>
        <button class="btn danger" id="del" type="button">Eliminar</button>
        <button class="btn secondary" data-close type="button">Cerrar</button>
      </div>
    </form>`,
    async (m) => {
      m.querySelector("#done")?.addEventListener("click", async () => {
        const note = m.querySelector("#note").value.trim();
        m.close();
        await markDone(t, null, note);
      });
      m.querySelector("#edit").addEventListener("click", () => editTask(t));
      m.querySelector("#del").addEventListener("click", async (e) => {
        const b = e.currentTarget;
        if (b.dataset.sure) {
          const tok = t.calEventId ? requestToken() : null;
          if (tok) await deleteEvent(t.calEventId, tok).catch((err) => console.error(err));
          await store.deleteTask(t.id);
          m.close();
          toast("Tarea eliminada");
        } else {
          b.dataset.sure = "1";
          b.textContent = "¿Seguro? Tocá de nuevo";
        }
      });
      const hist = await store.getHistory(t.id).catch(() => []);
      m.querySelector("#hist").innerHTML = hist.length
        ? hist
            .map(
              (h) => `<li><strong>${esc(friendly(h.doneDate))}</strong> · ${esc(memberName(h.doneBy))}
                ${h.note ? `<br><small>${esc(h.note)}</small>` : ""}</li>`
            )
            .join("")
        : `<li class="empty">Todavía no se hizo nunca.</li>`;
    }
  );
}

// ---------- alta y edición ----------
function editTask(t = null) {
  const r = t?.recurrence || { type: "once", every: 1, unit: "month" };
  const v = (x) => esc(x ?? "");
  openModal(
    `<form class="sheet" id="tf">
      <h2>${t ? "Editar tarea" : "Nueva tarea"}</h2>
      <label>Título<input name="title" required maxlength="80" value="${v(t?.title)}" placeholder="Ej.: Antipulgas perros"></label>
      <div class="two">
        <label>Categoría<select name="category">
          ${defaultCategories.map((c) => catOption(c, t?.category || defaultCategories[0])).join("")}
        </select></label>
        <label>Responsable<select name="assignee">
          <option value="">Sin asignar</option>
          ${members.map((m) => `<option value="${esc(m.email)}" ${m.email === t?.assignee ? "selected" : ""}>${esc(m.name)}</option>`).join("")}
        </select></label>
      </div>
      <div class="two">
        <label>Fecha<input type="date" name="dueDate" required value="${v(t?.dueDate || todayStr())}"></label>
        <label>Hora (opcional)<input type="time" name="time" value="${v(t?.time)}"></label>
      </div>
      <fieldset>
        <legend>Repetición</legend>
        <label class="radio"><input type="radio" name="type" value="once" ${r.type === "once" ? "checked" : ""}> Una sola vez</label>
        <label class="radio"><input type="radio" name="type" value="interval" ${r.type === "interval" ? "checked" : ""}> Cada cierto tiempo, desde que se hizo</label>
        <label class="radio"><input type="radio" name="type" value="fixed" ${r.type === "fixed" ? "checked" : ""}> En fechas fijas (ej.: el 10 de cada mes)</label>
        <div class="every" id="every">
          Cada <input type="number" name="every" min="1" max="365" value="${v(r.every || 1)}">
          <select name="unit">
            <option value="day" ${r.unit === "day" ? "selected" : ""}>día(s)</option>
            <option value="week" ${r.unit === "week" ? "selected" : ""}>semana(s)</option>
            <option value="month" ${r.unit === "month" ? "selected" : ""}>mes(es)</option>
          </select>
        </div>
      </fieldset>
      <label>Notas<textarea name="notes" rows="2" maxlength="500">${v(t?.notes)}</textarea></label>
      <div class="row">
        <button class="btn" type="submit">Guardar</button>
        <button class="btn secondary" type="button" data-close>Cancelar</button>
      </div>
    </form>`,
    (m) => {
      const form = m.querySelector("#tf");
      const sync = () => (m.querySelector("#every").hidden = form.type.value === "once");
      form.querySelectorAll("[name=type]").forEach((i) => i.addEventListener("change", sync));
      sync();
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const f = new FormData(form);
        const type = f.get("type");
        const recurrence = type === "once" ? { type } : { type, every: Number(f.get("every")) || 1, unit: f.get("unit") };
        if (type === "fixed" && recurrence.unit === "month") recurrence.anchorDay = parseInt(f.get("dueDate").slice(8), 10);
        const data = {
          title: f.get("title").trim(),
          category: f.get("category"),
          assignee: f.get("assignee") || null,
          dueDate: f.get("dueDate"),
          time: f.get("time") || null,
          notes: f.get("notes").trim(),
          recurrence,
          archived: false,
        };
        if (t) data.id = t.id;
        const tok = requestToken();
        try {
          const id = await store.saveTask(data);
          syncCal({ ...(t || {}), ...data, id }, tok);
          m.close();
          toast(t ? "Tarea actualizada" : "Tarea creada");
        } catch (err) {
          console.error(err);
          toast("No se pudo guardar. Probá de nuevo.");
        }
      });
    }
  );
}

// ---------- importar varias tareas ----------
function importTasks(text = "") {
  openModal(
    `<div class="sheet">
      <h2>Importar tareas</h2>
      <p class="small">Pegá una tabla con las columnas <strong>Título | Categoría | Responsable | Repetición | Fecha | Notas</strong>.
        La forma más fácil: copiá las instrucciones, pegáselas a Claude con tu lista de tareas y pegá acá la tabla que te devuelva.</p>
      <button class="btn secondary" id="copy-prompt" type="button">Copiar instrucciones para Claude</button>
      <textarea id="import-text" rows="9" placeholder="| Cambiar aceite | Auto | Eze | una vez | 20/12/2026 | |">${esc(text)}</textarea>
      <div class="row">
        <button class="btn" id="review" type="button">Revisar</button>
        <button class="btn secondary" data-close type="button">Cancelar</button>
      </div>
    </div>`,
    (m) => {
      m.querySelector("#copy-prompt").onclick = async () => {
        try {
          await navigator.clipboard.writeText(promptForClaude(defaultCategories, members));
          toast("Copiado. Pegalo en Claude y agregá tus tareas al final.");
        } catch {
          toast("No se pudo copiar");
        }
      };
      m.querySelector("#review").onclick = () => reviewImport(m.querySelector("#import-text").value);
    }
  );
}

function reviewImport(text) {
  const rows = parseTasks(text, { categories: defaultCategories, members, today: todayStr() });
  const ok = rows.filter((r) => r.task);
  openModal(
    `<div class="sheet">
      <h2>Revisar ${rows.length} tarea${rows.length === 1 ? "" : "s"}</h2>
      ${rows.length ? "" : `<p class="empty">No encontré tareas en el texto.</p>`}
      <ul class="list import-list">${rows
        .map(
          (r) => `<li class="card ${r.task ? "" : "bad"}">
            ${
              r.task
                ? `<div class="task-title">${esc(r.task.title)}</div>
                   <div class="task-meta">${catLabel(r.task.category)} · ${esc(r.task.assignee ? memberName(r.task.assignee) : "Sin asignar")} · ${esc(describe(r.task))} · ${esc(friendly(r.task.dueDate))}</div>`
                : `<div class="task-title">Línea ${r.line}</div>`
            }
            ${r.errors.map((e) => `<div class="msg err">✗ ${esc(e)}</div>`).join("")}
            ${r.warnings.map((w) => `<div class="msg warn">! ${esc(w)}</div>`).join("")}
          </li>`
        )
        .join("")}</ul>
      ${ok.length < rows.length ? `<p class="small">Las líneas con ✗ no se van a importar. Podés volver y corregirlas.</p>` : ""}
      <div class="row">
        ${ok.length ? `<button class="btn" id="do-import">Importar ${ok.length} tarea${ok.length === 1 ? "" : "s"}</button>` : ""}
        <button class="btn secondary" id="back">Volver</button>
      </div>
    </div>`,
    (m) => {
      m.querySelector("#back").onclick = () => importTasks(text);
      m.querySelector("#do-import")?.addEventListener("click", async (e) => {
        const tok = requestToken(); // antes de cualquier await
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = "Importando…";
        let n = 0;
        for (const r of ok) {
          try {
            const id = await store.saveTask(r.task);
            syncCal({ ...r.task, id }, tok);
            n++;
          } catch (err) {
            console.error(err);
          }
        }
        m.close();
        toast(n === ok.length ? `¡${n} tareas importadas!` : `Se importaron ${n} de ${ok.length}. Probá de nuevo con las que faltan.`);
      });
    }
  );
}

// ---------- navegación ----------
const routes = { hoy: viewHoy, tareas: viewTareas, compras: () => viewCompras($view), gastos: viewGastos, config: viewConfig };

function render() {
  if (!store.user) return viewLogin();
  if (!demoMode && members.length < 2) return viewSetup();
  const tab = (location.hash.replace("#/", "") || "hoy").split("?")[0];
  const view = routes[tab] || viewHoy;
  $tabbar.hidden = false;
  $tabbar.querySelectorAll("a").forEach((a) => a.classList.toggle("active", a.dataset.tab === tab));
  view();
}

window.addEventListener("hashchange", render);

store.onUser((user, error) => {
  unsubscribers.forEach((u) => u());
  unsubscribers = [];
  if (!user) return viewLogin(error);
  $who.textContent = user.name;
  if (!demoMode) initCalendar(user.email).catch((e) => console.warn(e));
  const refresh = () => { if (!$modal.open) render(); };
  unsubscribers = [
    store.subscribeTasks((list) => { tasks = list; refresh(); }),
    store.subscribe("expenses", (list) => { money.expenses = list; refresh(); }),
    store.subscribe("recurring", (list) => { money.recurring = list; refresh(); }),
    store.subscribe("shopping", (list) => { shopping.items = list; refresh(); }),
    store.subscribe("activity", (list) => { activity = list; refresh(); }),
    store.subscribeDoc("settings/main", (doc) => { money.settings = doc; refresh(); }),
    store.subscribeDoc("settings/members", (doc) => {
      if (demoMode || !doc?.list) return;
      setMembers(doc.list);
      const me = members.find((m) => m.email === user.email);
      if (me) $who.textContent = user.name = me.name;
      refresh();
    }),
  ];
  render();
});

$modal.addEventListener("close", render);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW", e));
}
