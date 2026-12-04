// Aviso de actualización del Service Worker (UpdateToast) (#72)
//
// Presenta una notificación persistente cuando existe una nueva versión lista
// para activarse (`waiting`) y ofrece un botón para aplicarla de inmediato.
class UpdateToast {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props || {};
    this.raiz = null;
    this.botonActualizar = null;
    this.alActualizar = null;
    this.destruido = false;
  }

  // Crea el contenedor del aviso (oculto inicialmente).
  crear() {
    if (!this.contenedor) return null;

    this.botonActualizar = Dom.crear('button', {
      clase: ['boton', 'boton--primario', 'toast-actualizacion__boton'],
      texto: 'Actualizar',
      atributos: { type: 'button' },
      eventos: {
        click: () => this.ejecutarActualizacion()
      }
    });

    const botonCerrar = Dom.crear('button', {
      clase: 'toast__cerrar',
      texto: '✕',
      atributos: {
        type: 'button',
        'aria-label': 'Cerrar aviso de actualización'
      },
      eventos: {
        click: () => this.ocultar()
      }
    });

    this.raiz = Dom.crear('div', {
      clase: 'toast-actualizacion',
      atributos: {
        role: 'status',
        'aria-live': 'polite',
        hidden: ''
      },
      hijos: [
        Dom.svg(
          ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
          { tamano: 20, clase: 'toast-actualizacion__icono' }
        ),
        Dom.crear('span', {
          clase: 'toast-actualizacion__texto',
          texto: 'Hay una nueva versión disponible.'
        }),
        this.botonActualizar,
        botonCerrar
      ]
    });

    this.contenedor.appendChild(this.raiz);
    return this.raiz;
  }

  // Muestra el aviso y guarda la acción (callback o ServiceWorkerRegistration).
  mostrar(objetivo) {
    if (this.destruido || !this.raiz) return;
    if (typeof objetivo === 'function') {
      this.alActualizar = objetivo;
    } else if (objetivo && typeof objetivo === 'object') {
      this.alActualizar = () => {
        if (objetivo.waiting) {
          objetivo.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      };
    } else if (typeof this.props.alActualizar === 'function') {
      this.alActualizar = this.props.alActualizar;
    }
    if (this.botonActualizar) this.botonActualizar.disabled = false;
    this.raiz.hidden = false;
  }

  // Dispara la actualización del Service Worker en espera.
  ejecutarActualizacion() {
    if (this.botonActualizar) this.botonActualizar.disabled = true;
    if (typeof this.alActualizar === 'function') {
      this.alActualizar();
    }
  }

  // Oculta el aviso sin destruir el componente.
  ocultar() {
    if (this.raiz) this.raiz.hidden = true;
  }

  // Elimina el aviso del DOM.
  destruir() {
    this.destruido = true;
    this.alActualizar = null;
    this.botonActualizar = null;
    if (this.raiz && this.raiz.parentNode) {
      this.raiz.parentNode.removeChild(this.raiz);
    }
    this.raiz = null;
  }
}
