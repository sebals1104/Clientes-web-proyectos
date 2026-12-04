// Instalación de la PWA: captura compartida de beforeinstallprompt (#72)
//
// El navegador emite `beforeinstallprompt` una sola vez y muy temprano; si
// nadie lo guarda, la opción de instalar se pierde hasta la siguiente visita.
// Este módulo lo captura al cargar, expone el estado y permite que la cabecera
// y la vista de Ajustes compartan un mismo pedido de instalación.
const Instalacion = {
  evento: null,
  oyentes: [],
  iniciada: false,
  instaladoEnSesion: false,

  // Empieza a escuchar el ciclo de instalación una sola vez.
  iniciar() {
    if (this.iniciada || typeof window === 'undefined') return;
    this.iniciada = true;
    window.addEventListener('beforeinstallprompt', evento => {
      if (typeof evento.preventDefault === 'function') evento.preventDefault();
      this.evento = evento;
      this.notificar();
    });
    window.addEventListener('appinstalled', () => {
      this.evento = null;
      this.instaladoEnSesion = true;
      this.notificar();
    });
  },

  // Indica si el navegador ya ofreció instalar la app en esta visita.
  disponible() {
    return Boolean(this.evento);
  },

  // Indica si la página corre en un contexto seguro (HTTPS o localhost).
  contextoSeguro() {
    if (typeof window === 'undefined' || typeof location === 'undefined') return false;
    if (typeof window.isSecureContext === 'boolean') return window.isSecureContext;
    const { protocol, hostname } = location;
    return protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  },

  // Indica si la app corre instalada (ventana propia) en este dispositivo.
  instalada() {
    if (typeof window === 'undefined') return false;
    if (this.instaladoEnSesion) return true;
    const propio = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
    return Boolean(propio || window.navigator.standalone === true);
  },

  // Clasifica la plataforma para mostrar instrucciones acordes al sistema.
  plataforma() {
    const agente = typeof navigator === 'undefined' ? '' : String(navigator.userAgent || '');
    const tactilMac = /Macintosh/.test(agente) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
    if (/iPad|iPhone|iPod/.test(agente) || tactilMac) return 'ios';
    if (/Android/.test(agente)) return 'android';
    return 'escritorio';
  },

  // Pide instalar la app y devuelve la elección del usuario como texto.
  async solicitar() {
    const evento = this.evento;
    if (!evento) return 'no-disponible';
    this.evento = null;
    this.notificar();
    try {
      if (typeof evento.prompt === 'function') evento.prompt();
      const eleccion = evento.userChoice && typeof evento.userChoice.then === 'function' ? await evento.userChoice : null;
      return eleccion && eleccion.outcome ? eleccion.outcome : 'desconocido';
    } catch (_) {
      return 'error';
    } finally {
      this.notificar();
    }
  },

  // Devuelve una copia del estado para pintar la interfaz.
  estado() {
    return {
      disponible: this.disponible(),
      instalada: this.instalada(),
      plataforma: this.plataforma(),
      contextoSeguro: this.contextoSeguro()
    };
  },

  // Suscribe una función a los cambios de estado y devuelve cómo desuscribirla.
  alCambiar(funcion) {
    this.oyentes.push(funcion);
    return () => {
      const indice = this.oyentes.indexOf(funcion);
      if (indice !== -1) this.oyentes.splice(indice, 1);
    };
  },

  // Avisa a los suscriptores con el estado actual.
  notificar() {
    const estado = this.estado();
    this.oyentes.slice().forEach(funcion => {
      try { funcion(estado); } catch (_) {}
    });
  }
};

if (typeof window !== 'undefined') Instalacion.iniciar();
