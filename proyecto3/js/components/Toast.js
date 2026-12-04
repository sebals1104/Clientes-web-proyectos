// Aviso transitorio (Toast) (#61)
//
// Contenedor de avisos breves que se apilan en la esquina inferior izquierda y
// desaparecen solos al cabo de unos segundos. Se crea una vez y se usa con
// `mostrar(mensaje, tipo)`; los tipos son 'exito', 'error', 'aviso' e 'info'.
// Los textos se insertan con textContent (nunca innerHTML).
class Toast {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;
    this.raiz = null;
    this.temporizadores = [];
    this.destruido = false;
  }

  // Crea el contenedor de avisos y lo agrega al DOM.
  crear() {
    this.raiz = document.createElement('div');
    this.raiz.className = 'toast';
    this.raiz.setAttribute('aria-live', 'polite');
    this.raiz.setAttribute('aria-atomic', 'false');
    this.contenedor.appendChild(this.raiz);
    this.configurarEventos();
    return this.raiz;
  }

  // Muestra un aviso; el tipo define el color y el icono.
  mostrar(mensaje, tipo = 'info') {
    if (!this.raiz || this.destruido) return;
    const item = document.createElement('div');
    item.className = 'toast__item toast__item--' + (Toast.tipos.includes(tipo) ? tipo : 'info');
    item.setAttribute('role', 'status');

    item.appendChild(Toast.icono(Toast.iconos[tipo] || Toast.iconos.info));
    const texto = document.createElement('span');
    texto.className = 'toast__texto';
    texto.textContent = mensaje;
    item.appendChild(texto);

    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'toast__cerrar';
    cerrar.setAttribute('aria-label', 'Cerrar aviso');
    cerrar.textContent = '✕';
    item.appendChild(cerrar);

    this.raiz.appendChild(item);

    const temporizador = setTimeout(() => this.quitar(item), Toast.duracion);
    this.temporizadores.push(temporizador);
    cerrar.addEventListener('click', () => {
      clearTimeout(temporizador);
      this.quitar(item);
    });
  }

  // Quita un aviso del DOM.
  quitar(item) {
    if (item && item.parentNode) item.parentNode.removeChild(item);
  }

  // Crea un icono SVG de 24 x 24 con el trazo de la app.
  static icono(paths) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'toast__icono');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    paths.forEach(d => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    return svg;
  }

  // Los avisos no escuchan nada: sus botones se manejan al crearlos.
  configurarEventos() {}

  // Cancela los temporizadores pendientes y saca el contenedor del DOM.
  destruir() {
    this.destruido = true;
    this.temporizadores.forEach(clearTimeout);
    this.temporizadores = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}

// Duración de cada aviso y tipos/iconos disponibles.
Toast.duracion = 4000;
Toast.tipos = ['exito', 'error', 'aviso', 'info'];
Toast.iconos = {
  exito: ['M5 12.5l4.5 4.5L19 7.5'],
  error: ['M6 6l12 12', 'M18 6L6 18'],
  aviso: ['M12 3 2.5 20h19L12 3z', 'M12 9v5', 'M12 17.5v.1'],
  info: ['M12 8v.1', 'M12 11.5v5', 'M12 17.5v.1']
};
