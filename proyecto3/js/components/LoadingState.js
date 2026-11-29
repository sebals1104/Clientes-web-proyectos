// Indicador de carga (#61)
//
// Muestra un mensaje con un giro animado, en la sección que está esperando una
// operación asíncrona. No bloquea el resto de la interfaz. Los textos entran
// por textContent.
class LoadingState {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;             // { texto }
    this.raiz = null;
  }

  // Crea el elemento raíz, lo agrega y pinta.
  crear() {
    this.raiz = document.createElement('div');
    this.raiz.className = 'estado-carga';
    this.raiz.setAttribute('role', 'status');
    this.raiz.setAttribute('aria-live', 'polite');
    this.contenedor.appendChild(this.raiz);
    this.configurarEventos();
    this.render();
    return this.raiz;
  }

  // Pinta el giro y el texto.
  render() {
    if (!this.raiz) return;
    this.raiz.replaceChildren();
    const giro = document.createElement('span');
    giro.className = 'estado-carga__giro';
    giro.setAttribute('aria-hidden', 'true');
    const texto = document.createElement('span');
    texto.className = 'estado-carga__texto';
    texto.textContent = this.props.texto || 'Cargando…';
    this.raiz.append(giro, texto);
  }

  // No escucha eventos.
  configurarEventos() {}

  // Saca su elemento del DOM.
  destruir() {
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
