// Capa de datos. Con Firebase configurado usa Firestore (sincronizado entre los dos
// y disponible sin conexión). Sin configurar, usa el "modo demo" en este navegador.
import { firebaseConfig, demoMembers } from "./config.js";
import { members, setMembers, memberName } from "./members.js";
import { nextDueAfterDone } from "./recurrence.js";
import { todayStr } from "./dates.js";

const FB = "https://www.gstatic.com/firebasejs/13.5.0";

// "?demo" en la dirección fuerza el modo demo (útil para probar sin tocar los datos reales).
export const demoMode = !firebaseConfig.apiKey || new URLSearchParams(location.search).has("demo");

export { memberName };

// Arma la actualización de una tarea al marcarla como hecha.
function completion(task, user, note) {
  const doneDate = todayStr();
  const next = nextDueAfterDone(task, doneDate);
  const entry = {
    doneBy: user.email,
    doneDate,
    dueDate: task.dueDate || null,
    note: note || "",
    at: Date.now(),
  };
  const patch = next ? { dueDate: next } : { archived: true };
  // Registro general de lo hecho (para el reparto semanal y las rachas).
  const activity = { taskId: task.id, title: task.title, category: task.category || null, doneBy: user.email, doneDate, at: entry.at };
  return { entry, activity, patch: { ...patch, lastDoneDate: doneDate, lastDoneBy: user.email } };
}

// ---------- Firebase ----------
function firebaseStore() {
  let app, auth, db, fs, au;
  const ready = (async () => {
    const appMod = await import(`${FB}/firebase-app.js`);
    au = await import(`${FB}/firebase-auth.js`);
    fs = await import(`${FB}/firebase-firestore.js`);
    app = appMod.initializeApp(firebaseConfig);
    auth = au.getAuth(app);
    db = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
    });
  })();

  let user = null;

  return {
    get user() { return user; },

    async onUser(cb) {
      await ready;
      au.onAuthStateChanged(auth, async (u) => {
        if (!u) {
          user = null;
          return cb(null);
        }
        const email = u.email.toLowerCase();
        // Las reglas de Firestore solo dejan leer a las cuentas del hogar:
        // si esta lectura falla por permisos, la cuenta no está habilitada.
        let doc;
        try {
          doc = await fs.getDoc(fs.doc(db, "settings", "members"));
        } catch (err) {
          if (err.code === "permission-denied") {
            await au.signOut(auth);
            return cb(null, `La cuenta ${email} no está habilitada en Ga-Rafa.`);
          }
          console.warn("Sin conexión al leer integrantes", err);
        }
        setMembers(doc?.exists() ? doc.data().list || [] : []);
        const firstName = (u.displayName || "").split(" ")[0];
        user = { email, name: memberName(email) === email ? firstName || email : memberName(email) };
        cb(user);
      });
    },

    async signIn() {
      await ready;
      const provider = new au.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await au.signInWithPopup(auth, provider);
    },

    async signOut() {
      await ready;
      await au.signOut(auth);
    },

    subscribeTasks(cb) {
      let unsub = () => {};
      ready.then(() => {
        unsub = fs.onSnapshot(fs.collection(db, "tasks"), (snap) => {
          cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, (err) => console.error("Error leyendo tareas", err));
      });
      return () => unsub();
    },

    async saveTask(task) {
      await ready;
      const { id, ...data } = task;
      data.updatedAt = Date.now();
      data.updatedBy = user.email;
      if (id) {
        await fs.setDoc(fs.doc(db, "tasks", id), data, { merge: true });
        return id;
      }
      data.createdAt = Date.now();
      data.createdBy = user.email;
      const ref = await fs.addDoc(fs.collection(db, "tasks"), data);
      return ref.id;
    },

    async deleteTask(id) {
      await ready;
      await fs.deleteDoc(fs.doc(db, "tasks", id));
    },

    async completeTask(task, note) {
      await ready;
      const { entry, activity, patch } = completion(task, user, note);
      const batch = fs.writeBatch(db);
      batch.set(fs.doc(fs.collection(db, "tasks", task.id, "history")), entry);
      batch.set(fs.doc(fs.collection(db, "activity")), activity);
      batch.update(fs.doc(db, "tasks", task.id), patch);
      await batch.commit();
      return patch;
    },

    async getHistory(taskId) {
      await ready;
      const q = fs.query(fs.collection(db, "tasks", taskId, "history"), fs.orderBy("at", "desc"));
      const snap = await fs.getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    // Genéricos para cualquier colección (gastos, gastos fijos, etc.).
    subscribe(name, cb) {
      let unsub = () => {};
      ready.then(() => {
        unsub = fs.onSnapshot(fs.collection(db, name), (snap) => {
          cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, (err) => console.error("Error leyendo " + name, err));
      });
      return () => unsub();
    },

    async save(name, obj) {
      await ready;
      const { id, ...data } = obj;
      data.updatedAt = Date.now();
      data.updatedBy = user.email;
      if (id) {
        await fs.setDoc(fs.doc(db, name, id), data, { merge: true });
        return id;
      }
      data.createdAt = Date.now();
      data.createdBy = user.email;
      return (await fs.addDoc(fs.collection(db, name), data)).id;
    },

    async remove(name, id) {
      await ready;
      await fs.deleteDoc(fs.doc(db, name, id));
    },

    async load(name, id) {
      await ready;
      const d = await fs.getDoc(fs.doc(db, name, id));
      return d.exists() ? { id: d.id, ...d.data() } : null;
    },

    // Un documento suelto, por ejemplo "settings/main".
    subscribeDoc(path, cb) {
      let unsub = () => {};
      ready.then(() => {
        unsub = fs.onSnapshot(fs.doc(db, ...path.split("/")), (d) => cb(d.exists() ? d.data() : null),
          (err) => console.error("Error leyendo " + path, err));
      });
      return () => unsub();
    },

    async saveDoc(path, data) {
      await ready;
      await fs.setDoc(fs.doc(db, ...path.split("/")), { ...data, updatedAt: Date.now() }, { merge: true });
    },

    // Avisos: pide permiso, registra este dispositivo y guarda su código en pushTokens.
    async enablePush(vapidKey) {
      await ready;
      const ms = await import(`${FB}/firebase-messaging.js`);
      if (!(await ms.isSupported())) throw new Error("unsupported");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("denied");
      const registration = await navigator.serviceWorker.ready;
      const token = await ms.getToken(ms.getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
      await fs.setDoc(fs.doc(db, "pushTokens", token), {
        token,
        email: user.email,
        device: navigator.userAgent.slice(0, 120),
        createdAt: Date.now(),
      });
      localStorage.setItem("garafa-push", "1");
      return token;
    },
  };
}

// ---------- Modo demo (localStorage) ----------
function demoStore() {
  const KEY = "garafa-demo";
  const load = () => ({ tasks: {}, history: {}, docs: {}, ...JSON.parse(localStorage.getItem(KEY) || "{}") });
  const list = (data, name) => Object.entries(data[name] || {}).map(([id, x]) => ({ id, ...x }));
  const listeners = new Map(); // nombre → Set de callbacks
  const save = (data) => {
    localStorage.setItem(KEY, JSON.stringify(data));
    for (const [name, set] of listeners) {
      const value = name.includes("/") ? data.docs[name] || null : list(data, name);
      set.forEach((cb) => cb(value));
    }
  };
  const listen = (name, cb, value) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(cb);
    cb(value);
    return () => listeners.get(name).delete(cb);
  };
  let user = null;
  let userCb = null;

  return {
    get user() { return user; },

    async onUser(cb) {
      userCb = cb;
      if (!members.length) setMembers(demoMembers);
      const email = localStorage.getItem(KEY + "-user");
      user = email ? { email, name: memberName(email) } : null;
      cb(user);
    },

    // En demo se elige con qué integrante "entrar".
    async signIn(email = demoMembers[0].email) {
      localStorage.setItem(KEY + "-user", email);
      user = { email, name: memberName(email) };
      userCb?.(user);
    },

    async signOut() {
      localStorage.removeItem(KEY + "-user");
      user = null;
      userCb?.(null);
    },

    subscribeTasks(cb) {
      return this.subscribe("tasks", cb);
    },

    async saveTask(task) {
      const data = load();
      const { id, ...rest } = task;
      const key = id || crypto.randomUUID();
      const prev = data.tasks[key] || { createdAt: Date.now(), createdBy: user.email };
      data.tasks[key] = { ...prev, ...rest, updatedAt: Date.now(), updatedBy: user.email };
      save(data);
      return key;
    },

    async deleteTask(id) {
      const data = load();
      delete data.tasks[id];
      delete data.history[id];
      save(data);
    },

    async completeTask(task, note) {
      const data = load();
      const { entry, activity, patch } = completion(task, user, note);
      (data.history[task.id] ||= []).push({ id: crypto.randomUUID(), ...entry });
      (data.activity ||= {})[crypto.randomUUID()] = activity;
      Object.assign(data.tasks[task.id], patch);
      save(data);
      return patch;
    },

    async getHistory(taskId) {
      return [...(load().history[taskId] || [])].sort((a, b) => b.at - a.at);
    },

    subscribe(name, cb) {
      return listen(name, cb, list(load(), name));
    },

    async save(name, obj) {
      const data = load();
      const { id, ...rest } = obj;
      const key = id || crypto.randomUUID();
      data[name] ||= {};
      const prev = data[name][key] || { createdAt: Date.now(), createdBy: user.email };
      data[name][key] = { ...prev, ...rest, updatedAt: Date.now(), updatedBy: user.email };
      save(data);
      return key;
    },

    async remove(name, id) {
      const data = load();
      delete data[name]?.[id];
      save(data);
    },

    async load(name, id) {
      const x = load()[name]?.[id];
      return x ? { id, ...x } : null;
    },

    subscribeDoc(path, cb) {
      return listen(path, cb, load().docs[path] || null);
    },

    async saveDoc(path, value) {
      const data = load();
      data.docs[path] = { ...(data.docs[path] || {}), ...value, updatedAt: Date.now() };
      save(data);
    },
  };
}

export const store = demoMode ? demoStore() : firebaseStore();
