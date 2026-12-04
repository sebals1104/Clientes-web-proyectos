// Service Worker de En Marcha (#72)
//
// Cachea el App Shell en la instalación, limpia versiones anteriores en
// activate, responde offline desde caché (con fallback a index.html para
// navegaciones) y soporta activación inmediata vía mensaje SKIP_WAITING.

const CACHE_NAME = 'en-marcha-app-shell-v12';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/styles.css',
  './vendor/chart.umd.js',
  './vendor/qrcode.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './js/catalog.js',
  './js/core/dom.js',
  './js/core/Router.js',
  './js/core/pwa.js',
  './js/core/instalacion.js',
  './js/app.js',
  './js/domain/money.js',
  './js/domain/odometer.js',
  './js/domain/fuelEfficiency.js',
  './js/domain/totals.js',
  './js/data/db.js',
  './js/data/prefs.js',
  './js/data/vehicles.js',
  './js/data/services.js',
  './js/data/parts.js',
  './js/data/fuelLogs.js',
  './js/data/backup.js',
  './js/components/LoadingState.js',
  './js/components/EmptyState.js',
  './js/components/ErrorState.js',
  './js/components/Modal.js',
  './js/components/ConfirmDialog.js',
  './js/components/Toast.js',
  './js/components/FilterBar.js',
  './js/components/VehicleCard.js',
  './js/components/ChartCard.js',
  './js/components/CustomSelect.js',
  './js/components/CustomDate.js',
  './js/components/CustomNumber.js',
  './js/components/CustomAutocomplete.js',
  './js/components/InstallPrompt.js',
  './js/components/OfflineBanner.js',
  './js/components/UpdateToast.js',
  './js/components/CodigoQR.js',
  './js/views/formularioVehiculo.js',
  './js/views/formularioServicio.js',
  './js/views/graficosResumen.js',
  './js/views/VistaResumen.js',
  './js/views/VistaVehiculos.js',
  './js/views/VistaVehiculoDetalle.js',
  './js/views/VistaServicios.js',
  './js/views/VistaServicioFormulario.js',
  './js/views/VistaServicioDetalle.js',
  './js/views/VistaParts.js',
  './js/views/VistaPartForm.js',
  './js/views/VistaPartDetail.js',
  './js/views/VistaFuel.js',
  './js/views/VistaHistory.js',
  './js/views/VistaSettings.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('./index.html'))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
