# Bitácora

**Bitácora** es una aplicación web SPA, en español, para controlar mantenimiento, reparaciones, repuestos, combustible y costos de uno o varios vehículos. Funciona sin backend: los datos permanecen en el navegador.

- **Aplicación:** `Bitácora`
- **Proyecto:** `REQ-2026C-VEH-01` v1.3
- **Tecnología:** JavaScript vanilla, sin frameworks, sin módulos ES y sin Web Components.
- **Estilos:** CSS propio con tokens, tema claro/oscuro, diseño responsive.
- **Persistencia:** IndexedDB para entidades; LocalStorage solo para preferencias.
- **Gráficos:** [Chart.js](https://www.chartjs.org/) **v4.6.2**, local en `vendor/chart.umd.js`, sin CDN. QRCode también es local (`vendor/qrcode.js`); no hay dependencias de runtime externas.
- **Arquitectura:** SPA por hash, pseudocomponentes y capas `data`, `domain`, `core`, `components`, `views`.
- **PWA:** implementada (#72) con `manifest.webmanifest`, `sw.js`, `InstallPrompt`, `OfflineBanner`, `UpdateToast`, `CodigoQR`, `Instalacion`, `PWA` y `_headers`.

## Estado actual e integración

La integración principal está completada en `main`. `index.html` carga shell **Bitácora**, estilos, catálogo, dominio, IndexedDB, stores, respaldo, `Router`, `Dom`, componentes, PWA, Chart.js/QRCode locales, las **12 vistas** y `js/app.js`. `app.js` aplica tema, construye la barra de navegación, inicializa `Toast`, registra las 12 rutas con fábricas y monta/destruye vistas mediante `Router`. **BarraNavegacion** está implementada como `<nav id="barra-navegacion">` + `construirNavegacion` + `actualizarNavegacionActiva` en `app.js`; no es un componente con archivo propio.

Sebastián completó sus issues, incluido **#72 PWA**, y `app.js`, `index.html`, `sw.js`, `manifest.webmanifest`, `_headers`, componentes e iconos están en `main`. **#71 está `closed` como `not_planned`**; la documentación/capturas están incluidas, pero el redeploy y validación siguen pendientes. Tu issue abierta es **#73**. Pendiente de mi issue:

- hay URL pública Netlify [https://frolicking-capybara-9a6347.netlify.app/](https://frolicking-capybara-9a6347.netlify.app/), pero el snapshot accesible no coincide todavía con `main` (`En Marcha` vs `Bitácora`);
- `docs/screenshots/` contiene capturas de las 12 vistas (`1440 × 900`, PNG);
- falta redeploy del snapshot actual y validación final; #71 está `closed` como `not_planned`, no `completed`;
- faltan evidencia de los 16 escenarios y validación general para cerrar #73.

## Requisitos

- Navegador moderno con JavaScript activado.
- Soporte de **IndexedDB** y **LocalStorage**.
- **HTTP/HTTPS**, preferiblemente HTTPS en producción. No se recomienda abrir con `file://`: IndexedDB, almacenamiento persistente y otras APIs pueden fallar.
- APIs web modernas usadas por la aplicación: `Promise.all` / `Promise.allSettled`, `CustomEvent`, `Intl`, `Blob`, `URL.createObjectURL`, `File.text`.
- `navigator.storage.estimate`, `navigator.storage.persist` y `navigator.storage.persisted` son opcionales; la vista muestra “No disponible” si no existen.
- No se necesita Node.js para ejecutar la aplicación, ni compilación, ni `npm install`. Un servidor estático es suficiente.
- Para comprobar sintaxis se recomienda Node.js; no hay `package.json`, tests automatizados ni scripts de build.

## Inicio rápido

Sirve **la carpeta `proyecto3/`** como raíz, no la carpeta del repositorio.

```sh
cd proyecto3
python -m http.server 8000
```

Abre:

```text
http://localhost:8000/
http://localhost:8000/index.html
```

Cualquier servidor estático funciona. No uses `npx` para la aplicación, ni CDNs, ni rutas absolutas al repositorio. No hay que ejecutar instalación ni build.

> La app monta automáticamente las vistas al cargar `app.js`. El servidor debe ser HTTP o HTTPS; para probar PWA/service worker usa HTTPS o `localhost`, no `file://`. Este comando no publica una URL de producción.

## Despliegue

Publica el contenido de `proyecto3/` en un host estático (GitHub Pages, Netlify, Vercel, Cloudflare Pages, Nginx, etc.).

- Usa `proyecto3/` como carpeta de publicación y `index.html` como entrada.
- Conserva `css/`, `js/`, `vendor/`, `assets/` y `docs/`.
- **No ejecutes `npm install` ni `npm run build`**: no existen y no son necesarios.
- Sirve `vendor/chart.umd.js` localmente; no sustituyas Chart.js por CDN.
- SPA por hash: no se requiere rewrite de historial al servidor para rutas `#/...`; sirve `index.html`.
- Usa HTTPS en producción para favorecer IndexedDB, LocalStorage, persistencia y PWA; service worker solo en HTTPS o `localhost`.
- Conserva `_headers`, `manifest.webmanifest`, `sw.js`, `vendor/qrcode.js`, iconos PWA y `docs/screenshots`. Si el host no soporta `_headers`, configura equivalentes MIME `application/manifest+json` y `Cache-Control` sin caché para `sw.js`, `index.html` y manifest.
- No hay API backend, variables secretas ni claves que publicar. Los datos viven en el navegador de cada usuario.
- **Despliegue Netlify (PWA):** [https://frolicking-capybara-9a6347.netlify.app/](https://frolicking-capybara-9a6347.netlify.app/). URL proporcionada por el usuario y accesible; sirve `manifest.webmanifest`, `sw.js`, app shell y PWA. `_headers` es soportado por Netlify.
  - **Snapshot pendiente:** el despliegue accesible todavía muestra `En Marcha` y `en-marcha-app-shell-v3`, mientras `main` actual usa `Bitácora` y `bitacora-app-shell-v4`. Hay que redesplegar `main` y volver a verificar; #71 está `closed` como `not_planned`, no `completed`.
  - La URL no acredita por sí sola la validación #73; #71 incluye README, capturas, despliegue y validación final.

## Rutas SPA

`Router` usa `#/`, `Router.RUTAS`, `Router.registrar`, `Router.navegar` y `Router.RUTAS` con patrones `:id`. Son doce rutas:

| Ruta | Vista |
|---|---|
| `#/dashboard` | `VistaResumen` |
| `#/vehicles` | `VistaVehiculos` |
| `#/vehicle/:id` | `VistaVehiculoDetalle` |
| `#/services` | `VistaServicios` |
| `#/service/new` | `VistaServicioFormulario` |
| `#/service/:id` | `VistaServicioDetalle` |
| `#/parts` | `VistaParts` |
| `#/part/new` | `VistaPartForm` |
| `#/part/:id` | `VistaPartDetail` |
| `#/fuel` | `VistaFuel` |
| `#/history` | `VistaHistory` |
| `#/settings` | `VistaSettings` |

Ejemplos: `#/dashboard`, `#/vehicle/1`, `#/service/new`, `#/service/2`, `#/part/3`, `#/settings`. `#/service/new` tiene prioridad sobre `#/service/:id`. `app.js` registra cada patrón con su fábrica; no se añaden rutas nuevas sin coordinar.

## Arquitectura

```text
proyecto3/
├── index.html
├── css/
│   ├── tokens.css
│   └── styles.css
├── js/
│   ├── catalog.js
│   ├── app.js                 # arranque, router y barra de navegación
│   ├── core/
│   │   ├── Router.js
│   │   ├── dom.js
│   │   ├── pwa.js
│   │   └── instalacion.js
│   ├── components/
│   │   ├── Modal.js
│   │   ├── ConfirmDialog.js
│   │   ├── Toast.js
│   │   ├── LoadingState.js
│   │   ├── EmptyState.js
│   │   ├── ErrorState.js
│   │   ├── FilterBar.js
│   │   ├── VehicleCard.js
│   │   ├── ChartCard.js
│   │   ├── CustomSelect.js
│   │   ├── CustomDate.js
│   │   ├── CustomAutocomplete.js
│   │   ├── InstallPrompt.js
│   │   ├── OfflineBanner.js
│   │   ├── UpdateToast.js
│   │   └── CodigoQR.js
│   ├── data/
│   │   ├── db.js
│   │   ├── vehicles.js
│   │   ├── services.js
│   │   ├── parts.js
│   │   ├── fuelLogs.js
│   │   ├── prefs.js
│   │   └── backup.js
│   ├── domain/
│   │   ├── money.js
│   │   ├── odometer.js
│   │   ├── fuelEfficiency.js
│   │   └── totals.js
│   └── views/
│       ├── VistaResumen.js
│       ├── graficosResumen.js
│       ├── formularioVehiculo.js
│       ├── formularioServicio.js
│       ├── VistaVehiculos.js
│       ├── VistaVehiculoDetalle.js
│       ├── VistaServicios.js
│       ├── VistaServicioFormulario.js
│       ├── VistaServicioDetalle.js
│       ├── VistaParts.js
│       ├── VistaPartForm.js
│       ├── VistaPartDetail.js
│       ├── VistaFuel.js
│       ├── VistaHistory.js
│       └── VistaSettings.js
├── vendor/chart.umd.js
├── vendor/qrcode.js
├── manifest.webmanifest
├── sw.js
├── _headers
├── assets/
├── docs/screenshots/
└── README.md
```

Sin módulos ES ni `import`/`export`; los scripts se cargan en orden con `<script src>`. `app.js` no debe cambiar la API de `db.js`; si una integración lo requiere, se coordina con Sebastián.

### Pseudocomponentes

Cada componente es una clase con constructor `(contenedor, props)` y métodos `crear()`, `render()`, `configurarEventos()`, `destruir()`. Un componente no modifica el DOM interno de otro. `destruir()` quita listeners, destruye hijos y, cuando aplica, instancias de Chart.js. Las vistas restaurables exponen `obtenerEstado()`. La comunicación usa `CustomEvent` **burbujeante** con `detail`; no se consulta ni se manipula el DOM de un componente hermano. `ChartCard` destruye la instancia anterior antes de redibujar y las vistas destruyen gráficos al salir.

Componentes disponibles: `Modal`, `ConfirmDialog`, `Toast`, `LoadingState`, `EmptyState`, `ErrorState`, `FilterBar`, `VehicleCard`, `ChartCard`, `CustomSelect`, `CustomDate`, `CustomAutocomplete`, `InstallPrompt`, `OfflineBanner`, `UpdateToast`, `CodigoQR`, `FormularioVehiculo`, `FormularioServicio`, `BarraNavegacion` (`app.js`, no archivo propio) y las **12 vistas**. `app.js` es el punto de entrada; no es un pseudocomponente visual.

### JavaScript asíncrono

Toda operación async usa `async/await` + `try/catch`. Operaciones independientes usan `Promise.all` o `Promise.allSettled` cuando corresponde. No se usa `.then()` en las vistas ni componentes nuevos; la infraestructura `DB` existente no se reescribe. Los errores se comunican al usuario con `Toast`, `ErrorState`, mensajes de formulario o `ConfirmDialog`, sin `alert`, `window.confirm` ni `window.prompt`; la confirmación destructiva se implementa con `ConfirmDialog`. `beforeinstallprompt` / `event.prompt()` es API nativa de instalación PWA, no `window.prompt`. No se usa `eval`, `new Function` ni `document.write`.

## Capa de datos

IndexedDB se abre mediante `DB`. No se escribe directamente en IndexedDB desde vistas. `DB.abrir`, `DB.enTransaccion`, `DB.agregar`, `DB.poner`, `DB.obtener`, `DB.todos`, `DB.porIndice`, `DB.contar`, `DB.limpiar`, `DB.eliminar` son la base; `pedir`, incluido por `DB.enTransaccion`, envuelve peticiones IndexedDB. No se deben renombrar ni cambiar sin coordinar.

- **Base:** `vehicle-maintenance`.
- **Versión:** `1`.
- **Transacciones:** lecturas atómicas coherentes y escrituras multi-store en una sola transacción cuando se necesita. `Respaldo` y cascadas usan `readwrite`; ante error se aborta.
- **IDs:** `autoIncrement: true`; se conservan IDs en respaldos; el autoincrement continúa tras importar.
- **Campos:** inglés `camelCase`.
- **`createdAt` / `updatedAt`:** ISO 8601.
- **Fechas de operación:** ISO 8601 local `YYYY-MM-DDTHH:mm`; filtros inclusivos; sin fechas futuras salvo servicios `pending`.
- **No hay entidades en LocalStorage.**

### Stores

| Store | Contenido | Índices |
|---|---|---|
| `vehicles` | vehículos, incluido `active`, `currentOdometer`, imagen opcional y notas | `alias`, `type`, `fuelType`, `active` |
| `services` | `maintenance` / `repair`, tareas embebidas, `partIds`, `laborCost`, `totalCost`, `status`, `completedAt` | `vehicleId`, `date`, `type`, `category`, `status`, `partIds` multiEntry |
| `parts` | repuestos, `unitCost`, `quantity`, `totalCost`, `vehicleId`, `category`, proveedor y notas | `vehicleId`, `date`, `category` |
| `fuelLogs` | `vehicleId`, `date`, `odometer`, `liters`, `unitPrice`, `totalCost`, `fullTank`, gasolinera, `fuelType`, notas | `vehicleId`, `date`, `fullTank` |

No se añaden stores sin migración y coordinación.

## Preferencias

`Prefs` usa LocalStorage con lectura tolerante y clave:

```text
vm.prefs
```

Valores por defecto:

```js
{
  theme: "light",
  distanceUnit: "km",
  currency: "USD",
  dateFormat: "dd/MM/yyyy",
  defaultVehicleId: null,
  lastPeriod: null,
  lastFilters: null,
  lastView: null,
  dismissedNotices: []
}
```

`VistaSettings` (#70) permite configurar tema, unidad km/mi, moneda, formato de fecha y vehículo por defecto. `theme: dark` aplica tema oscuro; claro fuerza `data-tema="claro"`. `Prefs.actualizar`, `Prefs.reemplazar`, `Prefs.borrar` guardan preferencias; no se guardan vehículos, servicios, repuestos ni cargas en LocalStorage.

**Unidad y moneda son solo presentación/captura.** km/mi no convierte históricos; `Odometro.kilometrosPorMilla = 1.609344`; los datos internos se guardan en km enteros. Cambiar moneda no convierte importes históricos ni recálculos. `Dinero` y `Odometro` usan `Intl`. `VistaSettings.monedasDisponibles()` ofrece **USD (dólares), VES (bolívares) y EUR (euros)**. Los formatos de fecha disponibles son `dd/MM/yyyy`, `MM/dd/yyyy`, `yyyy-MM-dd`. Otros valores `vm.*` no se usan para datos de negocio.

## Capturas

Capturas locales de `main`, sin datos reales, **1440 × 900 PNG**. Las rutas sin registro muestran sus estados vacíos/error. No se incluye información personal. No se afirma revisión visual automatizada; los PNG se comprueban como imágenes válidas y dimensiones.

| Vista | Captura |
|---|---|
| Resumen `#/dashboard` | [`docs/screenshots/01-resumen.png`](docs/screenshots/01-resumen.png) |
| Vehículos `#/vehicles` | [`docs/screenshots/02-vehiculos.png`](docs/screenshots/02-vehiculos.png) |
| Detalle vehículo `#/vehicle/:id` | [`docs/screenshots/03-vehiculo-detalle.png`](docs/screenshots/03-vehiculo-detalle.png) |
| Servicios `#/services` | [`docs/screenshots/04-servicios.png`](docs/screenshots/04-servicios.png) |
| Nuevo servicio `#/service/new` | [`docs/screenshots/05-nuevo-servicio.png`](docs/screenshots/05-nuevo-servicio.png) |
| Detalle servicio `#/service/:id` | [`docs/screenshots/06-servicio-detalle.png`](docs/screenshots/06-servicio-detalle.png) |
| Repuestos `#/parts` | [`docs/screenshots/07-repuestos.png`](docs/screenshots/07-repuestos.png) |
| Nuevo repuesto `#/part/new` | [`docs/screenshots/08-nuevo-repuesto.png`](docs/screenshots/08-nuevo-repuesto.png) |
| Detalle repuesto `#/part/:id` | [`docs/screenshots/09-repuesto-detalle.png`](docs/screenshots/09-repuesto-detalle.png) |
| Combustible `#/fuel` | [`docs/screenshots/10-combustible.png`](docs/screenshots/10-combustible.png) |
| Historial `#/history` | [`docs/screenshots/11-historial.png`](docs/screenshots/11-historial.png) |
| Ajustes `#/settings` | [`docs/screenshots/12-ajustes.png`](docs/screenshots/12-ajustes.png) |

## Respaldo

`Respaldo` (`js/data/backup.js`, #53) exporta/importa JSON:

```js
{
  schemaVersion: 1,
  app: "vehicle-maintenance",
  exportedAt: "…ISO 8601…",
  preferences: { /* Prefs */ },
  data: {
    vehicles: [],
    services: [],
    parts: [],
    fuelLogs: []
  }
}
```

- **`schemaVersion=1`**; versiones desconocidas se rechazan.
- **`app=vehicle-maintenance`**; otros archivos se rechazan.
- Validación previa: estructura, IDs, referencias vehículo/servicio/repuesto y listas de los cuatro stores.
- Resumen antes de importar; confirmación explícita.
- Importar reemplaza los datos en una sola transacción; `put`, no `add`, preserva IDs.
- `aplicarPreferencias` decide si se restauran preferencias; no se mezclan entidades en LocalStorage.
- Exportar produce JSON descargable con `Blob` + `URL.createObjectURL`, sin insertar contenido como HTML.
- `Respaldo.estimarUso` usa `navigator.storage.estimate`; `Respaldo.solicitarPersistencia` usa `navigator.storage.persist`. `VistaSettings` también consulta `navigator.storage.persisted`. `Respaldo.borrarTodo` limpia los cuatro stores y `Prefs`.
- `VistaSettings` ofrece **datos de ejemplo** ficticios mediante `ConfirmDialog`; no son datos reales.
- **Borrar todo** requiere `ConfirmDialog`, explicación de impacto, recomendación de exportar y confirmación por texto exacta `BORRAR TODO`. Borra `vehicles`, `services`, `parts`, `fuelLogs` y `vm.prefs`; no hay deshacer automático.

## Reglas de negocio

### Dinero

- Importes no negativos, **0 permitido**, números finitos.
- Dos decimales, redondeo **al final**, no acumular redondeos intermedios.
- `totalCost` de repuesto editable; por defecto `unitCost * quantity`, redondeado al final.
- Servicio: tareas + `laborCost` + `totalCost` de repuestos asociados; siempre recalculado, nunca confiar en total guardado.
- Solo servicios `status="completed"` suman gastos. `pending` se etiqueta y no suma; el costo pendiente se puede informar aparte.
- Gasto separado en mantenimiento, reparación, repuestos/combustible y total, según `Totales`.
- Formato `Intl`, sin decimales inventados.

### Odómetro

- Kilómetros internos, entero ≥ 0; máximo 9.999.999 según validación de vehículo.
- Monotónico por vehículo; servicios/cargas solo lo suben si su lectura es mayor.
- Nueva lectura no puede ser menor al actual. Al editar/eliminar se recalcula como máximo entre odómetro actual y lecturas restantes.
- km/mi solo presentación/captura; no cambia histórico ni dinero.
- **Rendimiento tanque a tanque** (`Rendimiento` / `FuelEfficiency`): entre cargas `fullTank`, sin incluir la primera lectura como consumo completo; cargas intermedias cuentan en consumo pero no inician tramo; sin datos suficientes devuelve `null`, no `0` inventado.
- Conversión km/mi no convierte litros ni importes.

### Vehículos y servicios

- Vehículo: alias 1–40, año 1950..año actual + 1 si se informa, placa opcional ≤12 alfanumérica única entre activos, `active`; otros datos siguen `Vehiculos.validar`.
- Archivar no borra historial; eliminar vehículo borra en cascada `services`, `parts`, `fuelLogs` y vehículo en una transacción.
- Servicio `maintenance` / `repair`; al menos una tarea con nombre o descripción; tareas con costo no negativo; `laborCost` no negativo; no duplicar mano de obra en tarea y campo; estado `pending` / `completed`.
- Repuesto asociado a un servicio más a lo sumo una vez; mismo vehículo; desasociar lo deja pendiente y recalcula servicio; eliminar repuesto retira referencia; eliminar servicio no borra repuesto.
- Combustible: `liters > 0`, precio ≥ 0, `fullTank`, `fuelType`, `totalCost`, no fechas futuras; `FuelLogs.totalesPeriodo`.
- Locale español, `Intl`, sin mostrar `null`/`undefined` como dato; `—` para “sin dato”.

## Seguridad, accesibilidad y formato

- **Seguridad XSS:** textos de usuario y API por `textContent` o atributos; no `innerHTML` con datos sin escape; `Dom.escape` disponible; sin `eval`, `new Function`, `document.write`.
- No `alert`, `window.confirm`, `window.prompt`. `Modal` / `ConfirmDialog` propios; `beforeinstallprompt` / `event.prompt()` es API PWA nativa.
- `Modal`: `role="dialog"`, `aria-modal`, `aria-labelledby`, foco atrapado, `Escape`, cierre por botón/velo, foco devuelto; `ConfirmDialog` cancela primero en acciones destructivas.
- **WCAG AA**, foco visible, etiquetas, `aria-live`, `role=status` / `role=alert`, `aria-invalid`, errores específicos, teclado y contraste por tokens.
- `LoadingState`, `EmptyState`, `ErrorState` + reintentar, `Toast`, estados vacíos; no se usa `innerHTML` con datos sin escape.
- `ChartCard` accesible con estado vacío y limpieza; colores de Chart.js leídos de CSS con `getComputedStyle`, sin colores literales.
- **Responsive 360–1920 px**, sin scroll horizontal; `prefers-reduced-motion`, `prefers-color-scheme`, `data-tema`, claro/oscuro.
- `lang="es"`, interfaz español, campos internos `camelCase`.
- No se cargan recursos externos por CDN; Chart.js y QRCode están en `vendor/`.

## Verificación

No hay `npm test`, `npm run build` ni tests automatizados en `package.json`. Sin tests automatizados no se afirma cobertura. Verificación manual recomendada:

1. Servir `proyecto3/` por HTTP.
2. Revisar consola, errores, `localStorage` y `vehicle-maintenance`.
3. Crear/editar/archivar/borrar vehículo; servicios pending/completed; repuestos; combustible; pendientes; paginación/filtros según vista.
4. Verificar monotonicidad odómetro, recalculo, dinero 2 decimales, `Intl`, km/mi sin cambio histórico, solo `completed` suma, rendimiento tanque a tanque.
5. Exportar/importar, validación de respaldo, preferencias, `storage.estimate`, `storage.persist`, `BORRAR TODO`, datos ejemplo.
6. Revisar foco, `Esc`, `Tab`, `aria`, teclado, tema, contraste, reduced motion y 360/1920 sin overflow.
7. `ChartCard.destruir`, `VistaResumen.destruir`, `VistaSettings.destruir`, `Router.destruir`, remount y `document.visibilityState`.
8. **#73**: 16 escenarios manuales y validación general; no cerrar sin evidencia.

Sintaxis sin build:

```sh
node --check js/views/VistaSettings.js
node --check js/views/VistaFuel.js
node --check js/views/VistaHistory.js
node --check js/views/VistaParts.js
node --check js/views/VistaPartForm.js
node --check js/views/VistaPartDetail.js
```

`git diff --check`, `git status`, `git shortlog -sn --all`; no commitear `prueba-*.html`, temporales, exports ni credenciales.

## Issues y documentación

Proyecto 3 usa issues `proyecto-3` + `fase-0`…`fase-5`. **#46–#73** están organizados por fases; estado actual consultar GitHub, no inferir por este README. Andrés y Sebastián trabajan en pareja sin pisar archivos ajenos; `db.js` no se cambia sin coordinación. Antes de push, quitar páginas temporales. Cerrar issues solo con aprobación.

- #70 ya implementada `VistaSettings`; cierre administrativo no implica que #71/#73 estén completas.
- **#71**: README + `docs/screenshots` + enlace de despliegue; la URL Netlify está registrada, las 12 capturas están incluidas, pero el snapshot necesita redeploy y validación final. Issue `closed` como `not_planned`, no `completed`.
- **#72**: PWA completada por Sebastián; requiere HTTPS o `localhost`, no `file://`; `manifest`, `sw`, `_headers`, iconos, instalación, offline, actualización y QR están en `main`.
- **#73**: 16 escenarios, restricciones, reparto de commits, `git shortlog -sn --all`, no >80 % en una persona; no se puede cerrar sin pruebas y evidencia. La integración `app.js`, `BarraNavegacion`, carga de scripts y `Router.registrar` ya está en `main`; no implica que los 16 escenarios estén validados.
- Tu pendiente es #73; no reabrir ni modificar #72 ni archivos de Sebastián sin coordinación.
