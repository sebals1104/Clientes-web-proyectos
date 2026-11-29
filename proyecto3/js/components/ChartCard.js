// Tarjeta de gráfico con ciclo de vida de Chart.js (#63)
//
// Envoltorio de un gráfico de Chart.js con estado vacío propio. Antes de crear
// un gráfico sobre el mismo lienzo llama a destroy() de la instancia anterior
// (sin lienzos duplicados ni fugas), y su destruir() libera el gráfico al salir
// de la vista. Chart.js se asume cargado como global `Chart` (vendor/).
class ChartCard {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;             // { titulo }
    this.raiz = null;
    this.lienzo = null;
    this.vacio = null;
    this.chart = null;
    this.oyentes = [];
    this.destruido = false;
  }

  // Crea la tarjeta con su título, el lienzo y el estado vacío.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'grafica';

    const titulo = document.createElement('h3');
    titulo.className = 'grafica__titulo';
    titulo.textContent = this.props.titulo || '';
    raiz.appendChild(titulo);

    const cuerpo = document.createElement('div');
    cuerpo.className = 'grafica__cuerpo';

    const lienzo = document.createElement('canvas');
    lienzo.className = 'grafica__lienzo';
    lienzo.setAttribute('role', 'img');
    lienzo.setAttribute('aria-label', this.props.titulo || 'Gráfico');
    cuerpo.appendChild(lienzo);

    const vacio = document.createElement('p');
    vacio.className = 'grafica__vacio';
    vacio.hidden = true;
    cuerpo.appendChild(vacio);

    raiz.appendChild(cuerpo);

    this.raiz = raiz;
    this.lienzo = lienzo;
    this.vacio = vacio;
    this.contenedor.appendChild(raiz);
    this.configurarEventos();
    return raiz;
  }

  // Dibuja (o redibuja) un gráfico. Si el config es null o no trae datos,
  // muestra el estado vacío. Antes de crear un gráfico destruye el anterior.
  dibujar(config, mensajeVacio) {
    if (this.destruido || !this.raiz) return;
    this.destruirGrafico();
    if (!config || !ChartCard.tieneDatos(config)) {
      this.mostrarVacio(mensajeVacio || 'Sin datos para mostrar.');
      return;
    }
    this.vacio.hidden = true;
    this.lienzo.hidden = false;
    this.chart = new Chart(this.lienzo, config);
  }

  // Muestra el estado vacío y libera el gráfico actual.
  mostrarVacio(mensaje) {
    this.destruirGrafico();
    this.vacio.textContent = mensaje || 'Sin datos para mostrar.';
    this.vacio.hidden = false;
    this.lienzo.hidden = true;
  }

  // Destruye la instancia de Chart.js anterior (sin fugas ni lienzos duplicados).
  destruirGrafico() {
    if (this.chart) {
      this.chart.destroy();
      this.chart = null;
    }
  }

  // Indica si un config tiene al menos un conjunto con datos.
  static tieneDatos(config) {
    const datasets = config && config.data && config.data.datasets;
    return Array.isArray(datasets) && datasets.some(ds => Array.isArray(ds.data) && ds.data.length > 0);
  }

  // No escucha eventos propios.
  configurarEventos() {}

  // Libera el gráfico, los listeners y saca su elemento del DOM.
  destruir() {
    this.destruido = true;
    this.destruirGrafico();
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
    this.lienzo = null;
    this.vacio = null;
  }
}
