// Sincronización de tareas asignadas con el calendario compartido "Hogar".
// Va solo de la app al calendario: crear, mover o borrar el evento de cada tarea.
// Cada uno conecta su cuenta una vez (Config). El permiso dura una hora y se renueva solo
// con un toque (un popup que se cierra enseguida), o se acumula como "pendiente".
import { calendarConfig } from "./config.js";
import { addUnits } from "./dates.js";

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const API = "https://www.googleapis.com/calendar/v3/calendars";
const TOKEN_KEY = "garafa-cal-token";
const CONNECTED_KEY = "garafa-cal-connected";

export const calendarEnabled = () => !!(calendarConfig.clientId && calendarConfig.calendarId);
export const isConnected = () => localStorage.getItem(CONNECTED_KEY) === "1";

// ---------- armado del evento (sin red, se prueba con node) ----------

// Solo las tareas asignadas, con fecha y sin terminar, van al calendario.
export function wantsEvent(task) {
  return !!(task.assignee && task.dueDate && !task.archived);
}

export function buildEvent(task, assigneeName, timeZone = calendarConfig.timeZone) {
  const summary = `[${assigneeName}] ${task.title}`;
  const description = [task.notes, "Tarea de Ga-Rafa. Marcala como hecha desde la app."].filter(Boolean).join("\n\n");
  if (!task.time) {
    return { summary, description, start: { date: task.dueDate }, end: { date: addUnits(task.dueDate, 1, "day") } };
  }
  const [h, m] = task.time.split(":").map(Number);
  const endMin = Math.min(h * 60 + m + 30, 23 * 60 + 59);
  const end = `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
  return {
    summary,
    description,
    start: { dateTime: `${task.dueDate}T${task.time}:00`, timeZone },
    end: { dateTime: `${task.dueDate}T${end}:00`, timeZone },
  };
}

// ---------- permiso de Google (Google Identity Services) ----------
let gisReady = null;
let tokenClient = null;
let pendingToken = null;

function loadGis() {
  gisReady ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = resolve;
    s.onerror = () => reject(new Error("No se pudo cargar Google"));
    document.head.appendChild(s);
  });
  return gisReady;
}

function storedToken() {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY));
    return t && t.expiresAt > Date.now() + 60_000 ? t.token : null;
  } catch {
    return null;
  }
}

// Prepara el cliente apenas arranca la app, para poder pedir el permiso
// sin demoras dentro de un toque (los navegadores bloquean popups fuera de un toque).
export async function initCalendar(email) {
  if (!calendarEnabled()) return;
  await loadGis();
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: calendarConfig.clientId,
    scope: SCOPE,
    hint: email,
    callback: (resp) => {
      const p = pendingToken;
      pendingToken = null;
      if (resp.error) return p?.reject(new Error(resp.error));
      localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: resp.access_token, expiresAt: Date.now() + resp.expires_in * 1000 }));
      localStorage.setItem(CONNECTED_KEY, "1");
      p?.resolve(resp.access_token);
    },
    error_callback: (err) => {
      const p = pendingToken;
      pendingToken = null;
      p?.reject(new Error(err?.type || "popup"));
    },
  });
}

// Llamar al principio de un toque (antes de cualquier await). Si hace falta renovar el permiso,
// abre el popup en ese momento. Devuelve una promesa con el token, o null si no hay calendario.
export function requestToken(interactive = false) {
  if (!calendarEnabled() || !tokenClient) return Promise.resolve(null);
  if (!interactive && !isConnected()) return Promise.resolve(null);
  const t = storedToken();
  if (t) return Promise.resolve(t);
  if (!pendingToken) {
    let resolve, reject;
    const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)));
    pendingToken = { promise, resolve, reject };
    tokenClient.requestAccessToken({ prompt: interactive ? "consent" : "" });
  }
  return pendingToken.promise;
}

export function disconnect() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(CONNECTED_KEY);
}

// ---------- llamadas a la API ----------
async function api(token, method, path, body) {
  const res = await fetch(`${API}/${encodeURIComponent(calendarConfig.calendarId)}/events${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) localStorage.removeItem(TOKEN_KEY);
  if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`Calendar ${res.status}`);
  return res.status === 204 || res.status === 404 || res.status === 410 ? { gone: res.status !== 204 } : res.json();
}

// Deja el evento de la tarea como corresponde. Devuelve los campos a guardar en la tarea:
// { calEventId, calPending }. Si no hay permiso, deja la tarea como pendiente de sincronizar.
export async function syncTask(task, assigneeName, tokenPromise) {
  if (!calendarEnabled()) return null;
  let token = null;
  try {
    token = await tokenPromise;
  } catch {
    token = null;
  }
  const needs = wantsEvent(task);
  if (!needs && !task.calEventId) return task.calPending ? { calPending: false } : null;
  if (!token) return { calPending: true };
  if (!needs) {
    await api(token, "DELETE", `/${task.calEventId}`);
    return { calEventId: null, calPending: false };
  }
  const event = buildEvent(task, assigneeName);
  if (task.calEventId) {
    const r = await api(token, "PATCH", `/${task.calEventId}`, event);
    if (!r.gone) return { calEventId: task.calEventId, calPending: false };
  }
  const created = await api(token, "POST", "", event);
  return { calEventId: created.id, calPending: false };
}

export async function deleteEvent(eventId, tokenPromise) {
  if (!calendarEnabled() || !eventId) return true;
  const token = await tokenPromise.catch(() => null);
  if (!token) return false;
  await api(token, "DELETE", `/${eventId}`);
  return true;
}
