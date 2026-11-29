// Estado de error con reintento (#61)
//
// Muestra un mensaje de error específico con un botón «Reintentar» que emite un
// CustomEvent 'reintentar' que burbujea; la vista dueña decide qué volver a
// pedir. Los textos entran por textContent.
class ErrorState {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;             // { titulo, mensaje, detalle, reintentarTexto }
    this.raiz = null;
    this.oyentes = [];              // { elemento, tipo, funcion }
  }

  // Crea el elemento raíz, lo agrega y pinta.
  crear() {
    this.raiz = document.createElement('div');
    this.raiz.className = 'estado-error';
    this.raiz.setAttribute('role', 'alert');
    this.contenedor.appendChild(this.raiz);
    this.configurarEventos();
    this.render();
    return this.raiz;
  }

  // Pinta el icono, el título, el mensaje y el botón Reintentar.
  render() {
    if (!this.raiz) return;
    this.raiz.replaceChildren();

    this.raiz.appendChild(ErrorState.icono());
    if (this.props.titulo) {
      const titulo = document.createElement('p');
      titulo.className = 'estado-error__titulo';
      titulo.textContent = this.props.titulo;
      this.raiz.appendChild(titulo);
    }
    const mensaje = document.createElement('p');
    mensaje.className = 'estado-error__mensaje';
    mensaje.textContent = this.props.mensaje || 'No pudimos completar la operación.';
    this.raiz.appendChild(mensaje);
    if (this.props.detalle) {
      const detalle = document.createElement('p');
      detalle.className = 'estado-error__detalle';
      detalle.textContent = this.props.detalle;
      this.raiz.appendChild(detalle);
    }
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'estado-error__reintentar';
    boton.dataset.accion = 'reintentar';
    boton.textContent = this.props.reintentarTexto || 'Reintentar';
    this.raiz.appendChild(boton);
  }

  // Crea un icono SVG propio (triángulo de alerta).
  static icono() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'estado-error__icono');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '32');
    svg.setAttribute('height', '32');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    ['M12 3 2.5 20.5h19L12 3z', 'M12 9.5v5', 'M12 17.5v.1'].forEach(d => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    return svg;
  }

  // Registra el click de Reintentar en la raíz.
  configurarEventos() {
    const alClick = evento => {
      const boton = evento.target.closest('button[data-accion="reintentar"]');
      if (!boton) return;
      this.raiz.dispatchEvent(new CustomEvent('reintentar', { bubbles: true }));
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
