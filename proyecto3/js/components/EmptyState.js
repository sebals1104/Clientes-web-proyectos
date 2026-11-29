// Estado vacío con acción opcional (#61)
//
// Muestra un mensaje cuando una consulta no devuelve datos, con una acción
// opcional (por ejemplo, «Agregar vehículo»). Al pulsar la acción emite un
// CustomEvent 'accion' que burbujea; la vista dueña decide qué hacer.
class EmptyState {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;             // { titulo, mensaje, ayuda, accionTexto }
    this.raiz = null;
    this.oyentes = [];              // { elemento, tipo, funcion }
  }

  // Crea el elemento raíz, lo agrega y pinta.
  crear() {
    this.raiz = document.createElement('div');
    this.raiz.className = 'estado-vacio';
    this.raiz.setAttribute('role', 'status');
    this.contenedor.appendChild(this.raiz);
    this.configurarEventos();
    this.render();
    return this.raiz;
  }

  // Pinta el icono, el título, el mensaje y la acción opcional.
  render() {
    if (!this.raiz) return;
    this.raiz.replaceChildren();

    this.raiz.appendChild(EmptyState.icono());
    if (this.props.titulo) {
      const titulo = document.createElement('p');
      titulo.className = 'estado-vacio__titulo';
      titulo.textContent = this.props.titulo;
      this.raiz.appendChild(titulo);
    }
    if (this.props.mensaje) {
      const mensaje = document.createElement('p');
      mensaje.className = 'estado-vacio__mensaje';
      mensaje.textContent = this.props.mensaje;
      this.raiz.appendChild(mensaje);
    }
    if (this.props.ayuda) {
      const ayuda = document.createElement('p');
      ayuda.className = 'estado-vacio__ayuda';
      ayuda.textContent = this.props.ayuda;
      this.raiz.appendChild(ayuda);
    }
    if (this.props.accionTexto) {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'estado-vacio__accion';
      boton.dataset.accion = 'accion';
      boton.textContent = this.props.accionTexto;
      this.raiz.appendChild(boton);
    }
  }

  // Crea un icono SVG propio (una caja vacía).
  static icono() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'estado-vacio__icono');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '32');
    svg.setAttribute('height', '32');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    ['M4 7.5 12 3.5l8 4v9l-8 4-8-4z', 'M4 7.5l8 4 8-4', 'M12 11.5v9'].forEach(d => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    return svg;
  }

  // Registra el click de la acción en la raíz.
  configurarEventos() {
    const alClick = evento => {
      const boton = evento.target.closest('button[data-accion="accion"]');
      if (!boton) return;
      this.raiz.dispatchEvent(new CustomEvent('accion', { bubbles: true }));
    };
    this.raiz.addEventListener('click', alClick);
    this.oyentes.push({ elemento: this.raiz, tipo: 'click', funcion: alClick });
  }

  // Libera el listener y saca su elemento del DOM.
  destruir() {
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
