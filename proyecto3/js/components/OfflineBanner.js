// Aviso de modo sin conexión (OfflineBanner) (#72)
//
// Muestra un banner discreto cuando el navegador pierde conectividad (`offline`)
// y lo oculta automáticamente al recuperarla (`online`).
class OfflineBanner {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props || {};
    this.raiz = null;
    this.oyenteOnline = null;
    this.oyenteOffline = null;
    this.destruido = false;
  }

  // Crea el banner y sincroniza su estado inicial con navigator.onLine.
  crear() {
    if (!this.contenedor) return null;

    this.raiz = Dom.crear('div', {
      clase: 'aviso-offline',
      atributos: {
        role: 'status',
        'aria-live': 'polite'
      },
      hijos: [
        Dom.svg(
          [
            'M2 2l20 20',
            'M8.5 16.5a5 5 0 0 1 7 0',
            'M5 13a10 10 0 0 1 5.2-2.6',
            'M15.3 10.7A10 10 0 0 1 19 13',
            'M12 20h.01'
          ],
          { tamano: 18, clase: 'aviso-offline__icono' }
        ),
        Dom.crear('span', {
          clase: 'aviso-offline__texto',
          texto: 'Sin conexión. Tus datos siguen disponibles en este dispositivo.'
        })
      ]
    });

    this.contenedor.appendChild(this.raiz);
    this.actualizarEstado();
    this.configurarEventos();
    return this.raiz;
  }

  // Escucha los cambios de conectividad del navegador.
  configurarEventos() {
    this.oyenteOnline = () => this.actualizarEstado();
    this.oyenteOffline = () => this.actualizarEstado();
    window.addEventListener('online', this.oyenteOnline);
    window.addEventListener('offline', this.oyenteOffline);
  }

  // Muestra el banner solo cuando navigator.onLine es falso.
  actualizarEstado() {
    if (this.destruido || !this.raiz) return;
    const sinConexion = typeof navigator !== 'undefined' && navigator.onLine === false;
    this.raiz.hidden = !sinConexion;
  }

  // Quita los oyentes y elimina el banner del DOM.
  destruir() {
    this.destruido = true;
    if (this.oyenteOnline) {
      window.removeEventListener('online', this.oyenteOnline);
      this.oyenteOnline = null;
    }
    if (this.oyenteOffline) {
      window.removeEventListener('offline', this.oyenteOffline);
      this.oyenteOffline = null;
    }
    if (this.raiz && this.raiz.parentNode) {
      this.raiz.parentNode.removeChild(this.raiz);
    }
    this.raiz = null;
  }
}
