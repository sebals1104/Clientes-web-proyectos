// Router por hash de la SPA (#58)
//
// Escucha los cambios de hash sin recargar, resuelve la ruta contra las
// fábricas registradas, monta y destruye las vistas y mantiene el título y el
// foco del documento. No conoce vistas concretas: solo recibe fábricas.
class Router {
  constructor(contenedor, props = {}) {
    if (!contenedor) throw new Error('Router necesita un contenedor.');
    const opciones = props || {};
    this.contenedor = contenedor;
    this.tituloBase = opciones.tituloBase || 'En Marcha';
    this.porDefecto = opciones.porDefecto || 'dashboard';
    this.rutas = [];
    this.vista = null;
    this.oyenteHash = null;
    (opciones.rutas || []).forEach(ruta => {
      if (ruta && ruta.patron) this.registrar(ruta.patron, ruta.fabrica, ruta.titulo);
    });
  }

  // Agrega una ruta con su fábrica y el título que se muestra en la pestaña.
  registrar(patron, fabrica, titulo) {
    this.rutas.push({ patron: String(patron), fabrica, titulo });
    return this;
  }

  // Enlaza hashchange y pinta la ruta actual, incluida la del deep link.
  iniciar() {
    if (!this.oyenteHash) {
      this.oyenteHash = () => this.alCambiarHash();
      window.addEventListener('hashchange', this.oyenteHash);
    }
    this.render();
    return this;
  }

  // Atiende el cambio de hash e ignora los anclajes que no son rutas.
  alCambiarHash() {
    const hash = location.hash || '';
    if (hash !== '' && hash !== '#' && hash.indexOf('#/') !== 0) return;
    this.render();
  }

  // Devuelve la ruta pedida, el patrón que la resuelve y sus parámetros.
  rutaActual() {
    const destino = this.resolverRuta();
    return { ruta: destino.ruta, patron: destino.patron, params: destino.params };
  }

  // Resuelve el hash actual y, si no es de ruta, cae en la ruta por defecto.
  resolverRuta() {
    const hash = typeof location === 'undefined' ? '' : location.hash || '';
    const esRuta = hash === '' || hash === '#' || hash.indexOf('#/') === 0;
    const crudo = esRuta && hash.indexOf('#/') === 0 ? hash.slice(2) : '';
    const ruta = crudo || this.porDefecto;
    const partes = this.partesDe(ruta);
    const coincidencia = this.buscarDefinicion(partes);
    return {
      ruta,
      patron: coincidencia ? coincidencia.patron : null,
      params: coincidencia ? coincidencia.params : {},
      definicion: coincidencia ? coincidencia.definicion : null
    };
  }

  // Separa la ruta en segmentos y decodifica cada uno con tolerancia a errores.
  partesDe(ruta) {
    return String(ruta).split('/').filter(Boolean).map(parte => {
      try {
        return decodeURIComponent(parte);
      } catch (error) {
        return parte;
      }
    });
  }

  // Busca la primera ruta registrada cuyo patrón coincide con los segmentos.
  buscarDefinicion(partes) {
    for (const definicion of this.rutas) {
      const patronPartes = String(definicion.patron).split('/').filter(Boolean);
      if (patronPartes.length !== partes.length) continue;
      const params = {};
      let coincide = true;
      for (let i = 0; i < patronPartes.length; i++) {
        const trozo = patronPartes[i];
        if (trozo.charAt(0) === ':') {
          params[trozo.slice(1)] = partes[i];
        } else if (trozo !== partes[i]) {
          coincide = false;
          break;
        }
      }
      if (coincide) return { patron: definicion.patron, params, definicion };
    }
    return null;
  }

  // Destruye la vista anterior, limpia el contenedor y monta la ruta pedida.
  render() {
    this.destruirVista();
    Dom.limpiar(this.contenedor);

    const destino = this.resolverRuta();
    const definicion = destino.definicion;
    if (!definicion || typeof definicion.fabrica !== 'function') {
      this.mostrarNoEncontrada(destino.ruta);
      return;
    }

    let vista = null;
    try {
      vista = definicion.fabrica(this.contenedor, destino.params);
      if (vista && typeof vista.crear === 'function') vista.crear();
    } catch (error) {
      if (vista && typeof vista.destruir === 'function') vista.destruir();
      Dom.limpiar(this.contenedor);
      this.mostrarNoEncontrada(destino.ruta);
      return;
    }

    if (!vista) {
      this.mostrarNoEncontrada(destino.ruta);
      return;
    }

    this.vista = vista;
    this.actualizarTitulo(definicion.titulo || definicion.patron);
    this.desplazarYEnfocar();
  }

  // Muestra el estado de error con un enlace al resumen y un reintento.
  mostrarNoEncontrada(motivo) {
    const pedida = motivo === null || motivo === undefined || motivo === ''
      ? this.rutaActual().ruta
      : motivo;
    const mensaje = 'No encontramos la página «' + pedida + '».';
    let bloque = null;
    let estado = null;

    if (typeof ErrorState === 'function') {
      estado = new ErrorState(this.contenedor, {
        titulo: 'Página no encontrada',
        mensaje,
        reintentarTexto: 'Reintentar'
      });
      bloque = estado.crear();
    } else {
      bloque = this.crearErrorSimple(mensaje);
      this.contenedor.appendChild(bloque);
    }

    bloque.appendChild(Dom.crear('a', {
      clase: 'estado-error__enlace',
      texto: 'Ir al resumen',
      atributos: { href: '#/dashboard' }
    }));
    bloque.addEventListener('reintentar', () => this.render());

    this.vista = estado;
    this.actualizarTitulo('Página no encontrada');
    this.desplazarYEnfocar();
  }

  // Construye un estado de error mínimo cuando ErrorState no está disponible.
  crearErrorSimple(mensaje) {
    const bloque = Dom.crear('div', { clase: 'estado-error', atributos: { role: 'alert' } });
    const titulo = Dom.crear('p', {
      clase: 'estado-error__titulo',
      texto: 'Página no encontrada'
    });
    const detalle = Dom.crear('p', { clase: 'estado-error__mensaje', texto: mensaje });
    const boton = Dom.crear('button', {
      clase: 'estado-error__reintentar',
      texto: 'Reintentar',
      atributos: { type: 'button', 'data-accion': 'reintentar' },
      eventos: { click: () => this.render() }
    });
    bloque.append(titulo, detalle, boton);
    return bloque;
  }

  // Actualiza el título del documento con la base y el título de la vista.
  actualizarTitulo(titulo) {
    document.title = this.tituloBase + ' · ' + titulo;
  }

  // Vuelve al inicio de la página y enfoca el contenedor si es enfocable.
  desplazarYEnfocar() {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
    const contenedor = this.contenedor;
    if (!contenedor || typeof contenedor.focus !== 'function') return;
    if (contenedor.tabIndex < 0 && !contenedor.hasAttribute('tabindex')) return;
    contenedor.focus({ preventScroll: true });
  }

  // Navega a una ruta normalizada; si ya es la actual, vuelve a pintarla.
  navegar(ruta) {
    const limpia = String(ruta === null || ruta === undefined ? '' : ruta)
      .replace(/^#/, '')
      .replace(/^\/+/, '');
    const destino = '#/' + limpia;
    if (location.hash === destino) {
      this.render();
      return;
    }
    location.hash = destino;
  }

  // Destruye la vista montada actual.
  destruirVista() {
    if (this.vista && typeof this.vista.destruir === 'function') this.vista.destruir();
    this.vista = null;
  }

  // Quita el listener, destruye la vista y limpia el contenedor.
  destruir() {
    if (this.oyenteHash) {
      window.removeEventListener('hashchange', this.oyenteHash);
      this.oyenteHash = null;
    }
    this.destruirVista();
    Dom.limpiar(this.contenedor);
  }
}

// Patrones y títulos de las doce rutas del documento, en su orden.
Router.RUTAS = [
  { patron: 'dashboard', titulo: 'Resumen' },
  { patron: 'vehicles', titulo: 'Vehículos' },
  { patron: 'vehicle/:id', titulo: 'Vehículo' },
  { patron: 'services', titulo: 'Servicios' },
  { patron: 'service/new', titulo: 'Nuevo servicio' },
  { patron: 'service/:id', titulo: 'Servicio' },
  { patron: 'parts', titulo: 'Repuestos' },
  { patron: 'part/new', titulo: 'Nuevo repuesto' },
  { patron: 'part/:id', titulo: 'Repuesto' },
  { patron: 'fuel', titulo: 'Combustible' },
  { patron: 'history', titulo: 'Historial' },
  { patron: 'settings', titulo: 'Ajustes' }
];
