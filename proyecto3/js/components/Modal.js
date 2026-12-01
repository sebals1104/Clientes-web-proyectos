// Diálogo modal accesible (#60)
//
// Superpone una caja centrada sobre un velo, con role="dialog", foco atrapado
// dentro de la caja y cierre con Escape, con el velo o con el botón ✕. Al
// cerrarse devuelve el foco al elemento que lo abrió. Todos los textos se
// asignan por textContent.
class Modal {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;             // { titulo, mensaje, contenido, alCerrar, cerrarTexto }
    this.raiz = null;
    this.velo = null;
    this.caja = null;
    this.cuerpo = null;
    this.cerrarBoton = null;
    this.origen = null;             // elemento que tenía el foco al abrir
    this.abierto = false;
    this.alTeclado = null;
    this.oyentes = [];              // { elemento, tipo, funcion }
    this.id = null;
  }

  // Crea el velo, la caja del diálogo y sus partes, y los agrega al contenedor.
  crear() {
    if (this.raiz) return this.raiz;

    Modal.contador += 1;
    this.id = 'modal-' + Modal.contador;

    this.raiz = document.createElement('div');
    this.raiz.className = 'modal';
    this.raiz.hidden = true;

    this.velo = document.createElement('div');
    this.velo.className = 'modal__velo';

    this.caja = document.createElement('div');
    this.caja.className = 'modal__caja';
    this.caja.setAttribute('role', 'dialog');
    this.caja.setAttribute('aria-modal', 'true');
    this.caja.setAttribute('aria-labelledby', this.id);
    this.caja.setAttribute('tabindex', '-1');

    const titulo = document.createElement('h2');
    titulo.className = 'modal__titulo';
    titulo.id = this.id;
    titulo.textContent = this.props.titulo || 'Diálogo';
    this.caja.appendChild(titulo);

    if (this.props.mensaje) {
      const mensaje = document.createElement('p');
      mensaje.className = 'modal__mensaje';
      mensaje.textContent = this.props.mensaje;
      this.caja.appendChild(mensaje);
    }

    this.cuerpo = document.createElement('div');
    this.cuerpo.className = 'modal__cuerpo';
    this.caja.appendChild(this.cuerpo);

    if (this.props.contenido && this.props.contenido.nodeType) {
      this.cuerpo.appendChild(this.props.contenido);
    }

    this.cerrarBoton = document.createElement('button');
    this.cerrarBoton.type = 'button';
    this.cerrarBoton.className = 'modal__cerrar';
    this.cerrarBoton.setAttribute('aria-label', this.props.cerrarTexto || 'Cerrar');
    this.cerrarBoton.textContent = '✕';
    this.caja.appendChild(this.cerrarBoton);

    this.raiz.append(this.velo, this.caja);
    this.contenedor.appendChild(this.raiz);
    this.configurarEventos();
    return this.raiz;
  }

  // Registra el cierre por click en el velo y en el botón ✕.
  configurarEventos() {
    const alClick = evento => {
      if (evento.target.closest && evento.target.closest('.modal__cerrar')) {
        this.cerrar();
        return;
      }
      if (evento.target === this.velo) this.cerrar();
    };
    this.raiz.addEventListener('click', alClick);
    this.oyentes.push({ elemento: this.raiz, tipo: 'click', funcion: alClick });
  }

  // Muestra el diálogo, atrapa el teclado y enfoca su primer control.
  abrir(disparador) {
    if (!this.raiz) this.crear();
    if (this.abierto) return;
    this.origen = disparador || document.activeElement;
    this.raiz.hidden = false;
    this.abierto = true;
    this.alTeclado = evento => this.manejarTeclado(evento);
    document.addEventListener('keydown', this.alTeclado);
    this.enfocarInicial();
  }

  // Enfoca el primer elemento enfocable de la caja; si no hay, la caja.
  enfocarInicial() {
    const enfocables = this.enfocables();
    if (enfocables.length > 0) enfocables[0].focus();
    else this.caja.focus();
  }

  // Devuelve los elementos enfocables disponibles dentro de la caja.
  enfocables() {
    const selector = 'button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
    return Array.prototype.slice
      .call(this.caja.querySelectorAll(selector))
      .filter(elemento => !elemento.disabled && elemento.getAttribute('aria-hidden') !== 'true');
  }

  // Cierra con Escape y mantiene el foco dentro de la caja con Tab.
  manejarTeclado(evento) {
    if (!this.abierto) return;

    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.cerrar();
      return;
    }
    if (evento.key !== 'Tab') return;

    const enfocables = this.enfocables();
    if (enfocables.length === 0) {
      evento.preventDefault();
      this.caja.focus();
      return;
    }

    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    const activo = document.activeElement;
    const fuera = !this.caja.contains(activo) || activo === this.caja;

    if (evento.shiftKey) {
      if (activo === primero || fuera) {
        evento.preventDefault();
        ultimo.focus();
      }
      return;
    }
    if (activo === ultimo || fuera) {
      evento.preventDefault();
      primero.focus();
    }
  }

  // Oculta el diálogo, libera el teclado y devuelve el foco a su origen.
  cerrar() {
    if (!this.abierto) return;
    this.raiz.hidden = true;
    document.removeEventListener('keydown', this.alTeclado);
    this.alTeclado = null;
    this.abierto = false;
    if (this.origen && typeof this.origen.focus === 'function' && document.contains(this.origen)) {
      this.origen.focus();
    }
    this.origen = null;
    if (typeof this.props.alCerrar === 'function') this.props.alCerrar();
  }

  // Cierra sin devolver el foco, quita los listeners y saca la raíz del DOM.
  destruir() {
    if (this.alTeclado) {
      document.removeEventListener('keydown', this.alTeclado);
      this.alTeclado = null;
    }
    this.abierto = false;
    this.origen = null;
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}

// Contador estático para que cada diálogo tenga un identificador único.
Modal.contador = 0;
