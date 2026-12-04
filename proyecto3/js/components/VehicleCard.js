// Tarjeta de vehículo reutilizable (#62)
//
// Muestra la imagen (o un icono propio), el alias con enlace a la ficha, la
// marca, el modelo, el año, el odómetro y el estado. El enlace emite 'abrir'
// con el id del vehículo sin impedir la navegación por hash. Los textos se
// insertan con textContent.
class VehicleCard {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;             // { vehiculo, imagen }
    this.vehiculo = props.vehiculo || {};
    this.imagen = props.imagen || '';
    this.raiz = null;
    this.oyentes = [];              // { elemento, tipo, funcion }
    this.destruido = false;
  }

  // Crea la tarjeta, la agrega al contenedor y la pinta.
  crear() {
    this.raiz = document.createElement('article');
    this.raiz.className = 'tarjeta-vehiculo';
    this.render();
    this.contenedor.appendChild(this.raiz);
    this.configurarEventos();
    return this.raiz;
  }

  // Pinta la media y el cuerpo con los datos actuales sin recrear la raíz.
  render() {
    if (!this.raiz) return;
    this.raiz.replaceChildren(this.crearMedia(), this.crearCuerpo());
  }

  // Crea la media: la imagen si existe o un icono propio de automóvil.
  crearMedia() {
    const media = document.createElement('div');
    media.className = 'tarjeta-vehiculo__media';

    const fuente = this.imagen || this.vehiculo.image;
    if (fuente) {
      const imagen = document.createElement('img');
      imagen.className = 'tarjeta-vehiculo__imagen';
      imagen.setAttribute('src', fuente);
      imagen.setAttribute('alt', this.vehiculo.alias || '');
      media.appendChild(imagen);
    } else {
      media.appendChild(VehicleCard.icono());
    }
    return media;
  }

  // Crea el cuerpo con el alias, el detalle y el pie de odómetro y estado.
  crearCuerpo() {
    const cuerpo = document.createElement('div');
    cuerpo.className = 'tarjeta-vehiculo__cuerpo';

    const titulo = document.createElement('h3');
    titulo.className = 'tarjeta-vehiculo__alias';
    const enlace = document.createElement('a');
    enlace.className = 'tarjeta-vehiculo__enlace';
    enlace.setAttribute('href', '#/vehicle/' + this.vehiculo.id);
    enlace.textContent = this.vehiculo.alias || '';
    titulo.appendChild(enlace);

    const detalle = document.createElement('p');
    detalle.className = 'tarjeta-vehiculo__detalle';
    detalle.textContent = this.textoDetalle();

    const pie = document.createElement('div');
    pie.className = 'tarjeta-vehiculo__pie';

    const odometro = document.createElement('span');
    odometro.className = 'tarjeta-vehiculo__odometro';
    odometro.textContent = VehicleCard.formatoOdometro(this.vehiculo.currentOdometer);

    // Sin dato, el vehículo se considera activo (igual que el store).
    const activo = this.vehiculo.active !== false;
    const estado = document.createElement('span');
    estado.className = 'tarjeta-vehiculo__estado tarjeta-vehiculo__estado--' + (activo ? 'activo' : 'archivado');
    estado.textContent = activo ? 'Activo' : 'Archivado';

    pie.append(odometro, estado);

    // Acción rápida para archivar o reactivar sin entrar a la ficha.
    const acciones = document.createElement('div');
    acciones.className = 'tarjeta-vehiculo__acciones';
    const alternar = document.createElement('button');
    alternar.type = 'button';
    alternar.className = 'tarjeta-vehiculo__accion';
    alternar.dataset.accion = 'alternar-activo';
    alternar.textContent = activo ? 'Archivar' : 'Reactivar';
    alternar.setAttribute('aria-label', (activo ? 'Archivar ' : 'Reactivar ') + (this.vehiculo.alias || 'vehículo'));
    acciones.appendChild(alternar);

    cuerpo.append(titulo, detalle, pie, acciones);
    return cuerpo;
  }

  // Compone «marca modelo · año» omitiendo las partes vacías.
  textoDetalle() {
    const partes = [this.vehiculo.brand, this.vehiculo.model]
      .map(parte => String(parte || '').trim())
      .filter(parte => parte !== '');
    const anio = Number(this.vehiculo.year) || 0;
    if (!anio) return partes.join(' ');
    return (partes.length ? partes.join(' ') + ' · ' : '') + anio;
  }

  // Crea un icono SVG propio de automóvil (24 x 24, color heredado).
  static icono() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'tarjeta-vehiculo__icono');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    ['M3.5 15.5v-2.4l2-4.9A2 2 0 0 1 7.3 7h9.4a2 2 0 0 1 1.8 1.2l2 4.9v2.4', 'M3.5 15.5h17', 'M7 11.5h10'].forEach(d => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    [[7.5, 16.5], [16.5, 16.5]].forEach(([cx, cy]) => {
      const rueda = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      rueda.setAttribute('cx', String(cx));
      rueda.setAttribute('cy', String(cy));
      rueda.setAttribute('r', '1.75');
      svg.appendChild(rueda);
    });
    return svg;
  }

  // Formatea el odómetro con separadores de español y la unidad de kilómetros.
  static formatoOdometro(valor) {
    return VehicleCard.formatoNumero.format(Number(valor) || 0) + ' km';
  }

  // Registra el click del enlace y el de la acción de archivar/reactivar.
  configurarEventos() {
    const alClick = evento => {
      const alternar = evento.target.closest('button[data-accion="alternar-activo"]');
      if (alternar) {
        this.raiz.dispatchEvent(new CustomEvent('alternar-activo', {
          bubbles: true,
          detail: { id: this.vehiculo.id, activo: this.vehiculo.active !== false }
        }));
        return;
      }
      const enlace = evento.target.closest('a.tarjeta-vehiculo__enlace');
      if (!enlace) return;
      this.raiz.dispatchEvent(new CustomEvent('abrir', { bubbles: true, detail: { id: this.vehiculo.id } }));
    };
    this.raiz.addEventListener('click', alClick);
    this.oyentes.push({ elemento: this.raiz, tipo: 'click', funcion: alClick });
  }

  // Actualiza los datos y vuelve a pintar sin recrear la raíz.
  actualizar(vehiculo) {
    this.vehiculo = vehiculo || {};
    if (this.raiz) this.render();
  }

  // Libera el listener y saca la tarjeta del DOM.
  destruir() {
    this.destruido = true;
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}

// Formateador de números en español.
VehicleCard.formatoNumero = new Intl.NumberFormat('es');
