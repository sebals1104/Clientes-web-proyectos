// Vista de listado de repuestos (#66)
//
// Lista los repuestos con filtros por vehículo, categoría, fecha, proveedor y
// estado (asociado/pendiente). Muestra los repuestos pendientes en un bloque
// separado con su monto total, y permite registrar nuevos repuestos (sin
// servicio desde aquí, o con servicio mediante el helper de modal), asociar,
// desasociar, editar, ver detalle y eliminar con confirmación.
class VistaParts {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props; // { toast }
    this.estado = {
      texto: '',
      desde: '',
      hasta: '',
      vehicleId: '',
      category: '',
      supplier: '',
      status: ''
    };
    this.raiz = null;
    this.elementos = {};
    this.filtroBar = null;
    this.vehiculos = [];
    this.servicios = [];
    this.repuestos = [];
    this.oyentes = [];
    this.modales = [];
    this.toastLocal = null;
    this.token = 0;
    this.destruido = false;
  }

  // Abre el modal de creación de repuesto (útil también desde un servicio).
  static abrirModalNuevo(opciones = {}) {
    const contenedor = document.createElement('div');
    let formVista = null;
    const modal = new Modal(document.body, {
      titulo: opciones.serviceId ? 'Agregar repuesto al servicio' : 'Nuevo repuesto',
      contenido: contenedor,
      alCerrar: () => {
        if (formVista) formVista.destruir();
      }
    });
    modal.crear();

    formVista = new VistaPartForm(contenedor, {
      serviceId: opciones.serviceId,
      vehicleId: opciones.vehicleId,
      modal: true,
      toast: opciones.toast,
      alGuardar: repuesto => {
        modal.cerrar();
        if (typeof opciones.alGuardar === 'function') opciones.alGuardar(repuesto);
      },
      alCancelar: () => modal.cerrar()
    });
    formVista.crear();
    modal.abrir(opciones.disparador);
    return modal;
  }

  // Crea la estructura base de la vista y carga los datos.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-repuestos';
    raiz.setAttribute('aria-labelledby', 'repuestos-titulo');

    const cabecera = document.createElement('div');
    cabecera.className = 'vista-cabecera';

    const titulo = document.createElement('h2');
    titulo.id = 'repuestos-titulo';
    titulo.textContent = 'Repuestos';

    const nuevo = document.createElement('button');
    nuevo.type = 'button';
    nuevo.className = 'boton boton--primario';
    nuevo.textContent = '+ Nuevo repuesto';
    this.escuchar(nuevo, 'click', () => this.abrirModalForm(null, nuevo));

    cabecera.append(titulo, nuevo);
    raiz.appendChild(cabecera);

    const resumen = document.createElement('div');
    resumen.className = 'resumen-indicadores';
    raiz.appendChild(resumen);

    const filtrosContenedor = document.createElement('div');
    filtrosContenedor.className = 'repuestos-filtros';
    raiz.appendChild(filtrosContenedor);

    const contenido = document.createElement('div');
    contenido.className = 'repuestos-contenido';
    raiz.appendChild(contenido);

    this.raiz = raiz;
    this.elementos = { nuevo, resumen, filtrosContenedor, contenido };
    this.contenedor.appendChild(raiz);
    this.cargar();
    return raiz;
  }

  // Carga vehículos, servicios y repuestos desde IndexedDB.
  async cargar() {
    const token = ++this.token;
    Dom.limpiar(this.elementos.contenido);
    const carga = typeof LoadingState === 'function'
      ? new LoadingState(this.elementos.contenido, { texto: 'Cargando repuestos…' })
      : null;
    if (carga) carga.crear();

    try {
      const [vehiculos, servicios, repuestos] = await Promise.all([
        Vehiculos.listar(),
        DB.todos('services'),
        Repuestos.listar()
      ]);
      if (this.destruido || token !== this.token) return;

      this.vehiculos = vehiculos;
      this.servicios = servicios.sort((a, b) => (a.date < b.date ? 1 : -1));
      this.repuestos = repuestos;

      this.construirFiltros();
      this.render();
    } catch (error) {
      if (this.destruido || token !== this.token) return;
      Dom.limpiar(this.elementos.contenido);
      if (typeof ErrorState === 'function') {
        const err = new ErrorState(this.elementos.contenido, {
          titulo: 'Error al cargar repuestos',
          mensaje: error && error.message ? error.message : 'No pudimos leer los repuestos.'
        });
        const nodo = err.crear();
        this.escuchar(nodo, 'reintentar', () => this.cargar());
      }
    }
  }

  // Crea o reconstruye la barra de filtros con opciones actualizadas.
  construirFiltros() {
    if (this.filtroBar) {
      this.filtroBar.destruir();
      this.filtroBar = null;
    }
    Dom.limpiar(this.elementos.filtrosContenedor);

    const proveedores = Array.from(new Set(
      this.repuestos.map(r => r.supplier).filter(Boolean)
    )).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));

    this.filtroBar = new FilterBar(this.elementos.filtrosContenedor, {
      textoEtiqueta: 'Buscar',
      textoPlaceholder: 'Nombre, marca, N° parte, proveedor…',
      filtros: [
        {
          nombre: 'vehicleId',
          etiqueta: 'Vehículo',
          todosTexto: 'Todos',
          valor: this.estado.vehicleId,
          opciones: this.vehiculos.map(v => ({ valor: String(v.id), etiqueta: v.alias }))
        },
        {
          nombre: 'category',
          etiqueta: 'Categoría',
          todosTexto: 'Todas',
          valor: this.estado.category,
          opciones: Enums.categoriasRepuesto
        },
        {
          nombre: 'supplier',
          etiqueta: 'Proveedor',
          todosTexto: 'Todos',
          valor: this.estado.supplier,
          opciones: proveedores.map(p => ({ valor: p, etiqueta: p }))
        },
        {
          nombre: 'status',
          etiqueta: 'Estado',
          todosTexto: 'Todos',
          valor: this.estado.status,
          opciones: [
            { valor: 'pending', etiqueta: 'Pendiente' },
            { valor: 'associated', etiqueta: 'Asociado' }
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
      this.estado.category = sel.category || '';
      this.estado.supplier = sel.supplier || '';
      this.estado.status = sel.status || '';
      this.render();
    });
  }

  // Filtra los repuestos según el estado actual.
  filtrados() {
    const desde = this.estado.desde ? this.estado.desde + 'T00:00:00' : '';
    const hasta = this.estado.hasta ? this.estado.hasta + 'T23:59:59' : '';
    const q = this.estado.texto.trim().toLowerCase();

    return this.repuestos.filter(r => {
      if (this.estado.vehicleId && Number(r.vehicleId) !== Number(this.estado.vehicleId)) return false;
      if (this.estado.category && r.category !== this.estado.category) return false;
      if (this.estado.supplier && r.supplier !== this.estado.supplier) return false;
      if (this.estado.status && r.status !== this.estado.status) return false;
      if (desde && r.date && r.date < desde) return false;
      if (hasta && r.date && r.date > hasta) return false;
      if (q) {
        const texto = [r.name, r.brand, r.partNumber, r.supplier, r.notes].join(' ').toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }

  // Pinta los indicadores y las listas de pendientes y asociados.
  render() {
    const lista = this.filtrados();
    const pendientes = lista.filter(r => r.status === 'pending');
    const asociados = lista.filter(r => r.status === 'associated');

    this.pintarResumen(lista, pendientes, asociados);

    const cont = this.elementos.contenido;
    Dom.limpiar(cont);

    if (this.repuestos.length === 0) {
      if (typeof EmptyState === 'function') {
        const vacio = new EmptyState(cont, {
          titulo: 'Sin repuestos registrados',
          mensaje: 'Registra repuestos sueltos o directamente desde un servicio.',
          accionTexto: 'Registrar repuesto'
        });
        const nodo = vacio.crear();
        this.escuchar(nodo, 'accion', () => this.abrirModalForm(null, nodo));
      }
      return;
    }

    if (lista.length === 0) {
      if (typeof EmptyState === 'function') {
        const vacio = new EmptyState(cont, {
          titulo: 'Sin coincidencias',
          mensaje: 'Ningún repuesto coincide con los filtros seleccionados.'
        });
        vacio.crear();
      }
      return;
    }

    // Bloque de pendientes aparte con su monto total
    if (pendientes.length > 0 && this.estado.status !== 'associated') {
      const totalPendientes = Dinero.sumar(pendientes.map(p => p.totalCost));
      cont.appendChild(this.crearSeccionLista(
        'Pendientes de asociar (' + pendientes.length + ')',
        'Total pendiente: ' + Dinero.formatear(totalPendientes),
        pendientes,
        'repuestos-seccion--pendientes'
      ));
    }

    // Bloque de asociados
    if (asociados.length > 0 && this.estado.status !== 'pending') {
      const totalAsociados = Dinero.sumar(asociados.map(p => p.totalCost));
      cont.appendChild(this.crearSeccionLista(
        'Asociados a servicios (' + asociados.length + ')',
        'Total asociado: ' + Dinero.formatear(totalAsociados),
        asociados,
        'repuestos-seccion--asociados'
      ));
    }
  }

  // Pinta las tarjetas resumen superiores.
  pintarResumen(lista, pendientes, asociados) {
    const cont = this.elementos.resumen;
    Dom.limpiar(cont);

    const totalPend = Dinero.sumar(pendientes.map(p => p.totalCost));
    const totalAsoc = Dinero.sumar(asociados.map(p => p.totalCost));
    const totalGen = Dinero.sumar(lista.map(p => p.totalCost));

    cont.append(
      this.crearIndicador('Repuestos mostrados', String(lista.length)),
      this.crearIndicador('Monto pendientes (' + pendientes.length + ')', Dinero.formatear(totalPend), 'informativo'),
      this.crearIndicador('Monto asociados (' + asociados.length + ')', Dinero.formatear(totalAsoc)),
      this.crearIndicador('Monto total', Dinero.formatear(totalGen), 'destacado')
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

  // Crea una sección con cabecera, subtotal y lista de repuestos.
  crearSeccionLista(tituloTexto, subtotalTexto, items, claseExtra) {
    const seccion = document.createElement('section');
    seccion.className = 'repuestos-seccion' + (claseExtra ? ' ' + claseExtra : '');

    const cabecera = document.createElement('div');
    cabecera.className = 'repuestos-seccion__cabecera';

    const titulo = document.createElement('h3');
    titulo.className = 'repuestos-seccion__titulo';
    titulo.textContent = tituloTexto;

    const subtotal = document.createElement('strong');
    subtotal.className = 'repuestos-seccion__total';
    subtotal.textContent = subtotalTexto;

    cabecera.append(titulo, subtotal);
    seccion.appendChild(cabecera);

    const ul = document.createElement('ul');
    ul.className = 'lista-registros';

    const mapaVeh = new Map(this.vehiculos.map(v => [Number(v.id), v.alias]));
    items.forEach(item => ul.appendChild(this.crearFilaRepuesto(item, mapaVeh)));
    seccion.appendChild(ul);
    return seccion;
  }

  // Crea una fila de repuesto con sus metadatos y acciones.
  crearFilaRepuesto(r, mapaVeh) {
    const li = document.createElement('li');
    li.className = 'registro-item' + (r.status === 'pending' ? ' registro-item--pendiente' : '');

    const info = document.createElement('div');
    info.className = 'registro-item__cuerpo';

    const tituloFila = document.createElement('div');
    tituloFila.className = 'registro-item__titulo-fila';

    const enlace = document.createElement('a');
    enlace.className = 'registro-item__titulo';
    enlace.href = '#/repuestos/' + r.id;
    enlace.textContent = r.name;

    const insignia = document.createElement('span');
    insignia.className = 'estado-insignia ' + (r.status === 'associated' ? 'estado-insignia--exito' : 'estado-insignia--aviso');
    insignia.textContent = r.status === 'associated' ? 'Asociado' : 'Pendiente';

    tituloFila.append(enlace, insignia);

    const meta = document.createElement('p');
    meta.className = 'registro-item__meta';
    const partes = [Dinero.formatearFecha(r.date)];
    if (r.vehicleId && mapaVeh.has(Number(r.vehicleId))) partes.push(mapaVeh.get(Number(r.vehicleId)));
    if (r.category) partes.push(Enums.etiquetaDe(Enums.categoriasRepuesto, r.category));
    if (r.supplier) partes.push(r.supplier);
    if (r.status === 'associated' && r.serviceDescription) {
      partes.push('Servicio: ' + r.serviceDescription);
    }
    meta.textContent = partes.join(' · ');

    info.append(tituloFila, meta);

    const importe = document.createElement('div');
    importe.className = 'registro-item__importe';
    const total = document.createElement('strong');
    total.className = 'registro-item__costo';
    total.textContent = Dinero.formatear(r.totalCost);
    const detalleCant = document.createElement('span');
    detalleCant.className = 'registro-item__sub';
    detalleCant.textContent = r.quantity + ' × ' + Dinero.formatear(r.unitCost);
    importe.append(total, detalleCant);

    const acciones = document.createElement('div');
    acciones.className = 'registro-item__acciones';

    const btnAsoc = document.createElement('button');
    btnAsoc.type = 'button';
    btnAsoc.className = 'boton boton--pequeno boton--secundario';
    btnAsoc.textContent = r.status === 'associated' ? 'Desasociar' : 'Asociar';
    this.escuchar(btnAsoc, 'click', () => {
      if (r.status === 'associated') this.desasociar(r);
      else this.abrirModalAsociar(r, btnAsoc);
    });

    const btnEditar = document.createElement('button');
    btnEditar.type = 'button';
    btnEditar.className = 'boton boton--pequeno boton--secundario';
    btnEditar.textContent = 'Editar';
    this.escuchar(btnEditar, 'click', () => this.abrirModalForm(r.id, btnEditar));

    const btnEliminar = document.createElement('button');
    btnEliminar.type = 'button';
    btnEliminar.className = 'boton boton--pequeno boton--peligro';
    btnEliminar.textContent = 'Eliminar';
    this.escuchar(btnEliminar, 'click', () => this.confirmarEliminar(r, btnEliminar));

    acciones.append(btnAsoc, btnEditar, btnEliminar);
    li.append(info, importe, acciones);
    return li;
  }

  // Abre el modal de creación o edición de repuesto.
  abrirModalForm(partId, disparador) {
    const contenedor = document.createElement('div');
    let formVista = null;
    const modal = new Modal(document.body, {
      titulo: partId ? 'Editar repuesto' : 'Nuevo repuesto',
      contenido: contenedor,
      alCerrar: () => {
        if (formVista) formVista.destruir();
      }
    });
    modal.crear();
    this.modales.push(modal);

    formVista = new VistaPartForm(contenedor, {
      id: partId,
      modal: true,
      toast: this.props.toast,
      alGuardar: () => {
        modal.cerrar();
        this.cargar();
      },
      alCancelar: () => modal.cerrar()
    });
    formVista.crear();
    modal.abrir(disparador);
  }

  // Abre modal para asociar un repuesto pendiente a un servicio compatible.
  abrirModalAsociar(repuesto, disparador) {
    const compatibles = this.servicios.filter(s =>
      !repuesto.vehicleId || Number(s.vehicleId) === Number(repuesto.vehicleId)
    );
    const contenido = document.createElement('div');
    contenido.className = 'modal-asociar';

    if (compatibles.length === 0) {
      const p = document.createElement('p');
      p.textContent = 'No hay servicios compatibles para asociar este repuesto.';
      contenido.appendChild(p);
      const modal = new Modal(document.body, { titulo: 'Asociar repuesto', contenido });
      modal.crear();
      this.modales.push(modal);
      modal.abrir(disparador);
      return;
    }

    const select = document.createElement('select');
    select.className = 'formulario__control';
    select.setAttribute('aria-label', 'Seleccionar servicio');
    const mapaVeh = new Map(this.vehiculos.map(v => [Number(v.id), v.alias]));
    compatibles.forEach(s => {
      const op = document.createElement('option');
      op.value = String(s.id);
      const alias = mapaVeh.get(Number(s.vehicleId)) || 'Vehículo';
      const desc = s.description || Enums.etiquetaDe(Enums.categoriasServicio, s.category) || 'Servicio';
      op.textContent = Dinero.formatearFecha(s.date) + ' · ' + alias + ' — ' + desc;
      select.appendChild(op);
    });

    const acciones = document.createElement('div');
    acciones.className = 'modal__acciones';
    const confirmar = document.createElement('button');
    confirmar.type = 'button';
    confirmar.className = 'boton boton--primario';
    confirmar.textContent = 'Asociar';
    acciones.appendChild(confirmar);
    contenido.append(select, acciones);

    const modal = new Modal(document.body, { titulo: 'Asociar «' + repuesto.name + '»', contenido });
    modal.crear();
    this.modales.push(modal);
    this.escuchar(confirmar, 'click', async () => {
      try {
        await Repuestos.asociarAServicio(repuesto.id, Number(select.value));
        modal.cerrar();
        this.notificar('Repuesto asociado al servicio.', 'exito');
        this.cargar();
      } catch (error) {
        this.notificar(error && error.message ? error.message : 'No pudimos asociar el repuesto.', 'error');
      }
    });
    modal.abrir(disparador);
  }

  // Desasocia un repuesto de su servicio actual.
  async desasociar(repuesto) {
    try {
      await Repuestos.desasociarDeServicio(repuesto.serviceId, repuesto.id);
      this.notificar('Repuesto desasociado.', 'exito');
      this.cargar();
    } catch (error) {
      this.notificar(error && error.message ? error.message : 'No pudimos desasociar el repuesto.', 'error');
    }
  }

  // Pide confirmación antes de eliminar un repuesto.
  confirmarEliminar(repuesto, disparador) {
    const detalle = repuesto.status === 'associated'
      ? 'Este repuesto está asociado a un servicio. Al eliminarlo se retirará del servicio y se recalculará su total.'
      : 'Esta acción eliminará el repuesto de forma permanente.';

    const dialogo = new ConfirmDialog(document.body, {
      titulo: 'Eliminar repuesto',
      mensaje: '¿Seguro que deseas eliminar «' + repuesto.name + '»?',
      detalle,
      confirmarTexto: 'Eliminar',
      alConfirmar: async () => {
        try {
          await Repuestos.eliminar(repuesto.id);
          this.notificar('Repuesto eliminado.', 'exito');
          this.cargar();
        } catch (error) {
          this.notificar(error && error.message ? error.message : 'No pudimos eliminar el repuesto.', 'error');
        }
      }
    });
    dialogo.crear();
    this.modales.push(dialogo);
    dialogo.abrir(disparador);
  }

  // Emite un aviso Toast.
  notificar(mensaje, tipo) {
    if (this.props.toast && typeof this.props.toast.mostrar === 'function') {
      this.props.toast.mostrar(mensaje, tipo);
      return;
    }
    if (typeof Toast === 'function') {
      if (!this.toastLocal) {
        this.toastLocal = new Toast(document.body);
        this.toastLocal.crear();
      }
      this.toastLocal.mostrar(mensaje, tipo);
    }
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
    if (this.toastLocal) {
      this.toastLocal.destruir();
      this.toastLocal = null;
    }
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
