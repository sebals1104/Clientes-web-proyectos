// Registro de Service Worker y ciclo de vida PWA (#72)
//
// Monta los componentes de instalación, estado sin conexión y aviso de
// actualización, y registra `./sw.js` en orígenes seguros (HTTPS o localhost).
const PWA = {
  iniciado: false,
  instanciaInstalacion: null,
  instanciaOffline: null,
  instanciaActualizacion: null,
  registro: null,

  // Indica si el entorno permite registrar un Service Worker.
  soportaServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    if (typeof location === 'undefined') return false;
    const { protocol, hostname } = location;
    return (
      protocol === 'https:' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]'
    );
  },

  // Inicializa la interfaz PWA y registra el Service Worker una sola vez.
  iniciar() {
    if (this.iniciado || typeof document === 'undefined') return;
    this.iniciado = true;

    const cabecera = document.querySelector('.cabecera');
    const vista = document.getElementById('vista');

    if (typeof InstallPrompt === 'function' && cabecera) {
      this.instanciaInstalacion = new InstallPrompt(cabecera);
      this.instanciaInstalacion.crear();
    }

    if (typeof OfflineBanner === 'function' && document.body) {
      const anfitrionOffline = document.createElement('div');
      anfitrionOffline.className = 'pwa-offline-contenedor';
      if (vista && vista.parentNode) {
        vista.parentNode.insertBefore(anfitrionOffline, vista);
      } else {
        document.body.appendChild(anfitrionOffline);
      }
      this.instanciaOffline = new OfflineBanner(anfitrionOffline);
      this.instanciaOffline.crear();
    }

    if (typeof UpdateToast === 'function' && document.body) {
      this.instanciaActualizacion = new UpdateToast(document.body);
      this.instanciaActualizacion.crear();
    }

    if (this.soportaServiceWorker()) {
      this.registrarServiceWorker();
    }
  },

  // Registra ./sw.js y escucha actualizaciones disponibles.
  async registrarServiceWorker() {
    let recargando = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (recargando) return;
      recargando = true;
      window.location.reload();
    });

    try {
      const registro = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      this.registro = registro;

      if (registro.waiting && this.instanciaActualizacion) {
        this.instanciaActualizacion.mostrar(registro);
      }

      registro.addEventListener('updatefound', () => {
        const nuevo = registro.installing;
        if (!nuevo) return;
        nuevo.addEventListener('statechange', () => {
          if (
            nuevo.state === 'installed' &&
            navigator.serviceWorker.controller &&
            this.instanciaActualizacion
          ) {
            this.instanciaActualizacion.mostrar(registro);
          }
        });
      });
    } catch (error) {
      // Fallo silencioso: la app sigue funcionando sin caché offline.
    }
  }
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => PWA.iniciar());
  } else {
    PWA.iniciar();
  }
}
