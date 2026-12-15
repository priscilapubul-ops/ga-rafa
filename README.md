# Ga-Rafa

App instalable (PWA) para organizar el hogar: tareas que se repiten, con historial, y (próximamente) gastos compartidos y Google Calendar.

## Estado

- **Etapa 1 (lista):** app instalable, ingreso con Google, tareas con repetición, responsable, filtros e historial.
- **Etapa 2 (lista):** gastos únicos y fijos, división proporcional al ingreso, saldo con "Saldar" y resumen mensual.
- Etapa 3: calendario "Hogar". Etapa 4: avisos diarios.

## Cómo está armada

Sin compilación: son archivos HTML, CSS y JavaScript que se publican tal cual en GitHub Pages.

| Archivo | Qué hace |
| --- | --- |
| `index.html`, `css/app.css` | Estructura y estilo |
| `js/app.js` | Pantallas (Hoy, Tareas, Gastos, Config) |
| `js/store.js` | Datos: Firebase, o "modo demo" en el navegador si no está configurado |
| `js/recurrence.js`, `js/dates.js` | Cálculo de la próxima fecha de cada tarea |
| `js/expenses.js`, `js/money.js` | Pantalla de gastos y cálculos de división y saldo |
| `js/config.js` | **Lo único que hay que completar:** datos de Firebase y los dos Gmail |
| `firestore.rules` | Reglas de seguridad para pegar en Firebase |
| `sw.js`, `manifest.webmanifest`, `icons/` | Lo que la hace instalable y usable sin conexión |

## Puesta en marcha

1. En `js/config.js`, pegar el `firebaseConfig`. Los integrantes se cargan en la app la primera vez que se entra (quedan en Firebase, no en el código).
2. En Firebase → Firestore Database → Reglas, pegar `firestore.rules` con los dos Gmail y publicar.
3. Subir todo a un repositorio de GitHub y activar GitHub Pages (Settings → Pages → rama `main`).
4. En Firebase → Authentication → Configuración → Dominios autorizados, agregar `USUARIO.github.io`.
5. Abrir `https://USUARIO.github.io/ga-rafa` en Chrome (Android) o Chrome/Edge (Windows) y tocar **Instalar**.

## Pruebas

```
npm test
```

Para probarla en la compu sin Firebase: `python3 -m http.server 8080` y abrir `http://localhost:8080` (arranca en modo demo).
