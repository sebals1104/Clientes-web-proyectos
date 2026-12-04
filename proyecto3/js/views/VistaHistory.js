// Vista de Historial (#68)
//
// Línea de tiempo unificada de servicios y cargas de combustible, ordenada por
// fecha descendente (y por fecha de creación ante empate). Incluye filtros por
// vehículo, tipo de registro, rango de fechas y texto, totales del período
// (general, servicios y combustible) y detalle de repuestos dentro del detalle
// de cada servicio.
class VistaHistory {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props; // { vehicleId, toast }
    this.estado = {
      texto: '',
      desde: '',
      hasta: '',
      vehicleId: props.vehicleId != null ? String(props.vehicleId) : '',
      tipo: ''
    };
    this.raiz = null;
    this.elementos = {};
    this.filtroBar = null;
    this.vehiculos = [];
    this.servicios = [];
    this.repuestos = [];
    this.cargas = [];
    this.oyentes = [];
    this.modales = [];
    this.token = 0;
    this.destruido = false;
  }

  // Crea la estructura base de la vista y carga los datos.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-historial';
    raiz.setAttribute('aria-labelledby', 'historial-titulo');

    const cabecera = document.createElement('div');
    cabecera.className = 'vista-cabecera';

    const titulo = document.createElement('h2');
    titulo.id = 'historial-titulo';
    titulo.textContent = 'Historial';

    cabecera.appendChild(titulo);
    raiz.appendChild(cabecera);

    const resumen = document.createElement('div');
    resumen.className = 'resumen-indicadores';
    raiz.appendChild(resumen);

    const filtrosContenedor = document.createElement('div');
    filtrosContenedor.className = 'historial-filtros';
    raiz.appendChild(filtrosContenedor);

    const contenido = document.createElement('div');
    contenido.className = 'historial-contenido';
    raiz.appendChild(contenido);

    this.raiz = raiz;
    this.elementos = { resumen, filtrosContenedor, contenido };
    this.contenedor.appendChild(raiz);

    this.escuchar(window, 'bitacora:datos-actualizados', () => this.cargar());
    this.cargar();
    return raiz;
  }

  // Carga vehículos, servicios, repuestos y cargas desde IndexedDB.
  async cargar() {
    const token = ++this.token;
    Dom.limpiar(this.elementos.contenido);
    const carga = typeof LoadingState === 'function'
      ? new LoadingState(this.elementos.contenido, { texto: 'Cargando historial…' })
      : null;
    if (carga) carga.crear();

    try {
      const [vehiculos, servicios, repuestos, cargas] = await Promise.all([
        Vehiculos.listar(),
        DB.todos('services'),
        DB.todos('parts'),
        DB.todos('fuelLogs')
      ]);
      if (this.destruido || token !== this.token) return;

      this.vehiculos = vehiculos;
      this.servicios = servicios;
      this.repuestos = repuestos;
      this.cargas = cargas;

      this.construirFiltros();
      this.render();
    } catch (error) {
      if (this.destruido || token !== this.token) return;
      Dom.limpiar(this.elementos.contenido);
      if (typeof ErrorState === 'function') {
        const err = new ErrorState(this.elementos.contenido, {
          titulo: 'Error al cargar el historial',
          mensaje: error && error.message ? error.message : 'No pudimos leer los registros.'
        });
        const nodo = err.crear();
        this.escuchar(nodo, 'reintentar', () => this.cargar());
      }
    }
  }

  // Construye la barra de filtros.
  construirFiltros() {
    if (this.filtroBar) {
      this.filtroBar.destruir();
      this.filtroBar = null;
    }
    Dom.limpiar(this.elementos.filtrosContenedor);

    this.filtroBar = new FilterBar(this.elementos.filtrosContenedor, {
      textoEtiqueta: 'Buscar',
      textoPlaceholder: 'Vehículo, descripción, taller, estación…',
      filtros: [
        {
          nombre: 'vehicleId',
          etiqueta: 'Vehículo',
          todosTexto: 'Todos',
          valor: this.estado.vehicleId,
          opciones: this.vehiculos.map(v => ({ valor: String(v.id), etiqueta: v.alias }))
        },
        {
          nombre: 'tipo',
          etiqueta: 'Tipo de registro',
          todosTexto: 'Todos',
          valor: this.estado.tipo,
          opciones: [
            { valor: 'servicio', etiqueta: 'Servicio' },
            { valor: 'combustible', etiqueta: 'Combustible' }
          ]
        }
      ]
    });
    const barra = this.filtroBar.crear();
    if (this.estado.texto && this.filtroBar.elementos.texto) {
      this.filtroBar.elementos.texto.value = this.estado.texto;
    }
    if (this.estado.desde && this.filtroBar.elementos.desde) {
      this.filtroBar.elementos.desde.value = this.estado.desde;
    }
    if (this.estado.hasta && this.filtroBar.elementos.hasta) {
      this.filtroBar.elementos.hasta.value = this.estado.hasta;
    }

    this.escuchar(barra, 'cambio', evento => {
      const d = evento.detail || {};
      const sel = d.selects || {};
      this.estado.texto = d.texto || '';
      this.estado.desde = d.desde || '';
      this.estado.hasta = d.hasta || '';
      this.estado.vehicleId = sel.vehicleId || '';
      this.estado.tipo = sel.tipo || '';
      this.render();
    });
  }

  // Construye la línea de tiempo unificada y ordenada.
  construirEntradas() {
    const mapaVeh = new Map(this.vehiculos.map(v => [Number(v.id), v.alias]));
    const mapaPartes = new Map(this.repuestos.map(p => [Number(p.id), p]));

    const entradasServicios = this.servicios.map(s => {
      const usados = (s.partsUsed || []).map(uso => ({
        partId: Number(uso.partId),
        name: uso.name,
        quantity: uso.quantity,
        unitCost: uso.unitCost,
        totalCost: uso.totalCost,
        existe: mapaPartes.has(Number(uso.partId))
      }));
      const costo = Totales.costoServicio(s);
      const vehiculo = mapaVeh.get(Number(s.vehicleId)) || 'Vehículo';
      const cat = s.category ? Enums.etiquetaDe(Enums.categoriasServicio, s.category) : '';
      const titulo = s.description || cat || (s.type === 'repair' ? 'Reparación' : 'Mantenimiento');
      return {
        tipo: 'servicio',
        id: s.id,
        vehicleId: Number(s.vehicleId),
        vehiculo,
        date: s.date || '',
        createdAt: s.createdAt || '',
        pendiente: s.status === 'pending',
        costo,
        titulo,
        subtitulo: [
          Dinero.formatearFecha(s.date),
          vehiculo,
          Odometro.formatear(s.odometer),
          s.workshop || null
        ].filter(Boolean).join(' · '),
        busqueda: [
          vehiculo,
          titulo,
          cat,
          s.workshop,
          s.notes,
          usados.map(u => u.name).join(' ')
        ].join(' ').toLowerCase(),
        registro: s,
        repuestosUsados: usados
      };
    });

    const entradasCombustible = this.cargas.map(c => {
      const vehiculo = mapaVeh.get(Number(c.vehicleId)) || 'Vehículo';
      const titulo = Dinero.formatearNumero(c.liters, 2) + ' L' + (c.gasStation ? ' · ' + c.gasStation : '');
      return {
        tipo: 'combustible',
        id: c.id,
        vehicleId: Number(c.vehicleId),
        vehiculo,
        date: c.date || '',
        createdAt: c.createdAt || '',
        pendiente: false,
        costo: Dinero.redondear(Number(c.totalCost) || 0),
        titulo,
        subtitulo: [
          Dinero.formatearFecha(c.date),
          vehiculo,
          Odometro.formatear(c.odometer),
          c.fullTank ? 'Tanque lleno' : 'Carga parcial'
        ].filter(Boolean).join(' · '),
        busqueda: [
          vehiculo,
          c.gasStation,
          c.fuelType,
          c.notes
        ].join(' ').toLowerCase(),
        registro: c,
        repuestosUsados: []
      };
    });

    return entradasServicios
      .concat(entradasCombustible)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
        return (b.id || 0) - (a.id || 0);
      });
  }

  // Filtra las entradas según vehículo, tipo, rango de fechas y texto.
  filtrar(entradas) {
    const desde = this.estado.desde ? this.estado.desde + 'T00:00:00' : '';
    const hasta = this.estado.hasta ? this.estado.hasta + 'T23:59:59' : '';
    const q = this.estado.texto.trim().toLowerCase();

    return entradas.filter(e => {
      if (this.estado.vehicleId && e.vehicleId !== Number(this.estado.vehicleId)) return false;
      if (this.estado.tipo && e.tipo !== this.estado.tipo) return false;
      if (desde && e.date && e.date < desde) return false;
      if (hasta && e.date && e.date > hasta) return false;
      if (q && !e.busqueda.includes(q)) return false;
      return true;
    });
  }

  // Pinta los totales del período y la línea de tiempo.
  render() {
    const todas = this.construirEntradas();
    const filtradas = this.filtrar(todas);
    this.pintarTotales(filtradas);

    const cont = this.elementos.contenido;
    Dom.limpiar(cont);

    if (todas.length === 0) {
      if (typeof EmptyState === 'function') {
        const vacio = new EmptyState(cont, {
          titulo: 'Sin registros en el historial',
          mensaje: 'Cuando registres servicios o cargas de combustible aparecerán aquí en orden cronológico.'
        });
        vacio.crear();
      }
      return;
    }

    if (filtradas.length === 0) {
      if (typeof EmptyState === 'function') {
        const vacio = new EmptyState(cont, {
          titulo: 'Sin coincidencias',
          mensaje: 'Ningún registro coincide con los filtros seleccionados.'
        });
        vacio.crear();
      }
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'lista-registros historial-lista';
    filtradas.forEach(e => ul.appendChild(this.crearFila(e)));
    cont.appendChild(ul);
  }

  // Pinta los totales del período: general, servicios (completados) y combustible.
  pintarTotales(filtradas) {
    const cont = this.elementos.resumen;
    Dom.limpiar(cont);

    const totalServicios = Dinero.sumar(
      filtradas
        .filter(e => e.tipo === 'servicio' && !e.pendiente)
        .map(e => e.costo)
    );
    const totalCombustible = Dinero.sumar(
      filtradas
        .filter(e => e.tipo === 'combustible')
        .map(e => e.costo)
    );
    const totalGeneral = Dinero.redondear(totalServicios + totalCombustible);

    cont.append(
      this.crearIndicador('Registros', String(filtradas.length)),
      this.crearIndicador('Total servicios', Dinero.formatear(totalServicios)),
      this.crearIndicador('Total combustible', Dinero.formatear(totalCombustible), 'informativo'),
      this.crearIndicador('Total del período', Dinero.formatear(totalGeneral), 'destacado')
    );
  }

  // Crea una tarjeta de indicador.
  crearIndicador(etiqueta, valor, variante) {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'indicador' + (variante ? ' indicador--' + variante : '');
    const nombre = document.createElement('span');
    nombre.className = 'indicador__etiqueta';
    nombre.textContent = etiqueta;
    const dato = document.createElement('strong');
    dato.className = 'indicador__valor';
    dato.textContent = valor;
    tarjeta.append(nombre, dato);
    return tarjeta;
  }

  // Crea una fila de la línea de tiempo con etiqueta distintiva y detalle.
  crearFila(entrada) {
    const li = document.createElement('li');
    li.className = 'registro' + (entrada.pendiente ? ' registro--pendiente' : '');

    const etiqueta = document.createElement('span');
    etiqueta.className = 'registro__tipo registro__tipo--' + entrada.tipo;
    etiqueta.textContent = entrada.tipo === 'servicio' ? 'Servicio' : 'Combustible';

    const cuerpo = document.createElement('div');
    cuerpo.className = 'registro__cuerpo';

    const principal = document.createElement('span');
    principal.className = 'registro__principal';
    principal.textContent = entrada.titulo + (entrada.pendiente ? ' · Pendiente' : '');

    const secundario = document.createElement('span');
    secundario.className = 'registro__secundario';
    secundario.textContent = entrada.subtitulo;

    cuerpo.append(principal, secundario);

    const derecha = document.createElement('div');
    derecha.className = 'historial-item__derecha';

    const costo = document.createElement('strong');
    costo.className = 'registro__costo';
    costo.textContent = entrada.pendiente ? 'Pendiente' : Dinero.formatear(entrada.costo);

    derecha.appendChild(costo);

    if (entrada.tipo === 'servicio') {
      const btnDetalle = document.createElement('button');
      btnDetalle.type = 'button';
      btnDetalle.className = 'boton boton--pequeno boton--secundario';
      btnDetalle.textContent = 'Ver detalle';
      this.escuchar(btnDetalle, 'click', () => this.abrirDetalleServicio(entrada, btnDetalle));
      derecha.appendChild(btnDetalle);
    }

    li.append(etiqueta, cuerpo, derecha);
    return li;
  }

  // Muestra el detalle del servicio incluyendo sus tareas y repuestos asociados.
  abrirDetalleServicio(entrada, disparador) {
    const s = entrada.registro;
    const contenido = document.createElement('div');
    contenido.className = 'historial-detalle-servicio';

    const meta = document.createElement('p');
    meta.className = 'registro-item__meta';
    meta.textContent = entrada.subtitulo;
    contenido.appendChild(meta);

    if (s.description) {
      const desc = document.createElement('p');
      desc.textContent = s.description;
      contenido.appendChild(desc);
    }

    if ((s.tasks || []).length > 0) {
      const hTareas = document.createElement('h4');
      hTareas.textContent = 'Tareas (' + s.tasks.length + ')';
      const ulTareas = document.createElement('ul');
      ulTareas.className = 'historial-detalle__lista';
      s.tasks.forEach(t => {
        const item = document.createElement('li');
        item.textContent = t.name + ' — ' + Dinero.formatear(t.cost);
        ulTareas.appendChild(item);
      });
      contenido.append(hTareas, ulTareas);
    }

    const hRep = document.createElement('h4');
    hRep.textContent = 'Repuestos usados (' + entrada.repuestosUsados.length + ')';
    contenido.appendChild(hRep);

    if (entrada.repuestosUsados.length === 0) {
      const sinRep = document.createElement('p');
      sinRep.className = 'registro-item__meta';
      sinRep.textContent = 'Este servicio no usó repuestos.';
      contenido.appendChild(sinRep);
    } else {
      const ulRep = document.createElement('ul');
      ulRep.className = 'historial-detalle__lista';
      entrada.repuestosUsados.forEach(p => {
        const item = document.createElement('li');
        const detalle = p.name + ' (' + p.quantity + ' × ' + Dinero.formatear(p.unitCost) + ') — ' + Dinero.formatear(p.totalCost);
        if (p.existe) {
          const enlace = document.createElement('a');
          enlace.href = '#/part/' + p.partId;
          enlace.textContent = detalle;
          item.appendChild(enlace);
        } else {
          item.textContent = detalle;
        }
        ulRep.appendChild(item);
      });
      contenido.appendChild(ulRep);
    }

    const pie = document.createElement('div');
    pie.className = 'modal__acciones';
    const irServicio = document.createElement('a');
    irServicio.className = 'boton boton--primario';
    irServicio.href = '#/service/' + s.id;
    irServicio.textContent = 'Ir al servicio';
    pie.appendChild(irServicio);
    contenido.appendChild(pie);

    const modal = new Modal(document.body, {
      titulo: entrada.titulo,
      contenido
    });
    modal.crear();
    this.modales.push(modal);
    this.escuchar(irServicio, 'click', () => modal.cerrar());
    modal.abrir(disparador);
  }

  // Registra un listener para limpiarlo al destruir.
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Libera listeners, filtros, modales y nodos.
  destruir() {
    this.destruido = true;
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.filtroBar) {
      this.filtroBar.destruir();
      this.filtroBar = null;
    }
    this.modales.forEach(m => { if (m && typeof m.destruir === 'function') m.destruir(); });
    this.modales = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
