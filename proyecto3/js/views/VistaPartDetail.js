// Vista de detalle de repuesto (#66)
//
// Muestra toda la información de un repuesto, su estado (asociado o pendiente),
// el servicio que lo referencia (con enlace), y acciones para editar, eliminar
// con confirmación, asociar a un servicio o desasociar.
class VistaPartDetail {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props; // { id, toast }
    this.partId = Number(props.id);
    this.raiz = null;
    this.cuerpo = null;
    this.repuesto = null;
    this.vehiculo = null;
    this.servicio = null;
    this.serviciosDisponibles = [];
    this.vehiculos = [];
    this.oyentes = [];
    this.modales = [];
    this.toastLocal = null;
    this.token = 0;
    this.destruido = false;
  }

  // Crea la estructura base y carga el detalle del repuesto.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-repuesto-detalle';
    raiz.setAttribute('aria-labelledby', 'repuesto-detalle-titulo');

    const cabecera = document.createElement('div');
    cabecera.className = 'vista-cabecera';

    const titulo = document.createElement('h2');
    titulo.id = 'repuesto-detalle-titulo';
    titulo.textContent = 'Detalle de repuesto';

    const volver = document.createElement('a');
    volver.className = 'boton boton--secundario';
    volver.href = '#/repuestos';
    volver.textContent = '← Repuestos';

    cabecera.append(titulo, volver);
    raiz.appendChild(cabecera);

    const cuerpo = document.createElement('div');
    cuerpo.className = 'repuesto-detalle__cuerpo';
    raiz.appendChild(cuerpo);

    this.raiz = raiz;
    this.cuerpo = cuerpo;
    this.contenedor.appendChild(raiz);
    this.cargar();
    return raiz;
  }

  // Carga el repuesto, su vehículo y el servicio asociado.
  async cargar() {
    const token = ++this.token;
    Dom.limpiar(this.cuerpo);
    const carga = typeof LoadingState === 'function' ? new LoadingState(this.cuerpo, { texto: 'Cargando repuesto…' }) : null;
    if (carga) carga.crear();

    try {
      const [repuesto, servicio, vehiculos, servicios] = await Promise.all([
        Repuestos.obtener(this.partId),
        Repuestos.servicioDe(this.partId),
        Vehiculos.listar(),
        DB.todos('services')
      ]);
      if (this.destruido || token !== this.token) return;

      if (!repuesto) {
        this.mostrarError('No encontramos este repuesto.');
        return;
      }

      this.repuesto = repuesto;
      this.servicio = servicio;
      this.vehiculos = vehiculos;
      this.vehiculo = repuesto.vehicleId
        ? vehiculos.find(v => Number(v.id) === Number(repuesto.vehicleId)) || null
        : null;
      this.serviciosDisponibles = servicios
        .filter(s => !repuesto.vehicleId || Number(s.vehicleId) === Number(repuesto.vehicleId))
        .sort((a, b) => (a.date < b.date ? 1 : -1));

      Dom.limpiar(this.cuerpo);
      this.render();
    } catch (error) {
      if (this.destruido || token !== this.token) return;
      this.mostrarError(error && error.message ? error.message : 'No pudimos cargar el repuesto.');
    }
  }

  // Muestra estado de error con reintento.
  mostrarError(mensaje) {
    Dom.limpiar(this.cuerpo);
    if (typeof ErrorState === 'function') {
      const err = new ErrorState(this.cuerpo, { titulo: 'Repuesto no disponible', mensaje });
      const nodo = err.crear();
      this.escuchar(nodo, 'reintentar', () => this.cargar());
    } else {
      const p = document.createElement('p');
      p.textContent = mensaje;
      this.cuerpo.appendChild(p);
    }
  }

  // Pinta la ficha completa del repuesto.
  render() {
    const r = this.repuesto;
    const asociado = Boolean(this.servicio);

    const tarjeta = document.createElement('article');
    tarjeta.className = 'detalle-tarjeta';

    const encabezado = document.createElement('div');
    encabezado.className = 'detalle-tarjeta__encabezado';

    const nombre = document.createElement('h3');
    nombre.className = 'detalle-tarjeta__titulo';
    nombre.textContent = r.name;

    const insignia = document.createElement('span');
    insignia.className = 'estado-insignia ' + (asociado ? 'estado-insignia--exito' : 'estado-insignia--aviso');
    insignia.textContent = asociado ? 'Asociado' : 'Pendiente';

    encabezado.append(nombre, insignia);
    tarjeta.appendChild(encabezado);

    // Lista de datos clave
    const lista = document.createElement('dl');
    lista.className = 'detalle-lista';

    this.agregarDato(lista, 'Categoría', r.category ? Enums.etiquetaDe(Enums.categoriasRepuesto, r.category) : 'Sin categoría');
    this.agregarDato(lista, 'Vehículo', this.vehiculo ? this.vehiculo.alias : 'Sin vehículo asignado', this.vehiculo ? '#/vehiculos/' + this.vehiculo.id : null);
    this.agregarDato(lista, 'Fecha', Dinero.formatearFecha(r.date));
    this.agregarDato(lista, 'Proveedor', r.supplier || '—');
    this.agregarDato(lista, 'Marca', r.brand || '—');
    this.agregarDato(lista, 'Número de parte', r.partNumber || '—');
    this.agregarDato(lista, 'Cantidad', Dinero.formatearNumero(r.quantity, 0));
    this.agregarDato(lista, 'Costo unitario', Dinero.formatear(r.unitCost));
    this.agregarDato(lista, 'Costo total', Dinero.formatear(r.totalCost));
    if (r.notes) this.agregarDato(lista, 'Notas', r.notes);

    tarjeta.appendChild(lista);

    // Bloque de servicio asociado
    const bloqueServicio = document.createElement('div');
    bloqueServicio.className = 'repuesto-servicio-bloque';

    const sub = document.createElement('h4');
    sub.textContent = 'Servicio que lo referencia';
    bloqueServicio.appendChild(sub);

    if (this.servicio) {
      const desc = this.servicio.description || Enums.etiquetaDe(Enums.categoriasServicio, this.servicio.category) || 'Servicio';
      const info = document.createElement('p');
      info.className = 'repuesto-servicio-bloque__info';

      const enlace = document.createElement('a');
      enlace.href = '#/servicios/' + this.servicio.id;
      enlace.textContent = Dinero.formatearFecha(this.servicio.date) + ' · ' + desc;
      info.appendChild(enlace);

      const desasociar = document.createElement('button');
      desasociar.type = 'button';
      desasociar.className = 'boton boton--secundario';
      desasociar.textContent = 'Desasociar del servicio';
      this.escuchar(desasociar, 'click', () => this.desasociar());

      bloqueServicio.append(info, desasociar);
    } else {
      const info = document.createElement('p');
      info.className = 'repuesto-servicio-bloque__vacio';
      info.textContent = 'Este repuesto todavía no está asociado a ningún servicio.';

      const asociar = document.createElement('button');
      asociar.type = 'button';
      asociar.className = 'boton boton--primario';
      asociar.textContent = 'Asociar a un servicio';
      this.escuchar(asociar, 'click', () => this.abrirModalAsociar(asociar));

      bloqueServicio.append(info, asociar);
    }

    tarjeta.appendChild(bloqueServicio);

    // Barra de acciones
    const acciones = document.createElement('div');
    acciones.className = 'detalle-tarjeta__acciones';

    const editar = document.createElement('button');
    editar.type = 'button';
    editar.className = 'boton boton--secundario';
    editar.textContent = 'Editar';
    this.escuchar(editar, 'click', () => this.abrirModalEditar(editar));

    const eliminar = document.createElement('button');
    eliminar.type = 'button';
    eliminar.className = 'boton boton--peligro';
    eliminar.textContent = 'Eliminar';
    this.escuchar(eliminar, 'click', () => this.confirmarEliminar(eliminar));

    acciones.append(editar, eliminar);
    tarjeta.appendChild(acciones);

    this.cuerpo.appendChild(tarjeta);
  }

  // Agrega un par etiqueta/valor a la lista de definición.
  agregarDato(lista, etiqueta, valor, href) {
    const fila = document.createElement('div');
    fila.className = 'detalle-lista__fila';

    const dt = document.createElement('dt');
    dt.className = 'detalle-lista__etiqueta';
    dt.textContent = etiqueta;

    const dd = document.createElement('dd');
    dd.className = 'detalle-lista__valor';
    if (href) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = valor;
      dd.appendChild(a);
    } else {
      dd.textContent = valor;
    }

    fila.append(dt, dd);
    lista.appendChild(fila);
  }

  // Desasocia el repuesto del servicio actual.
  async desasociar() {
    try {
      await Repuestos.desasociarDeServicio(this.servicio.id, this.partId);
      this.notificar('Repuesto desasociado del servicio.', 'exito');
      this.cargar();
    } catch (error) {
      this.notificar(error && error.message ? error.message : 'No pudimos desasociar el repuesto.', 'error');
    }
  }

  // Abre un modal para elegir un servicio compatible y asociar el repuesto.
  abrirModalAsociar(disparador) {
    const contenido = document.createElement('div');
    contenido.className = 'modal-asociar';

    if (this.serviciosDisponibles.length === 0) {
      const aviso = document.createElement('p');
      aviso.textContent = 'No hay servicios disponibles para este vehículo.';
      contenido.appendChild(aviso);
    } else {
      const select = document.createElement('select');
      select.className = 'formulario__control';
      select.setAttribute('aria-label', 'Seleccionar servicio');
      const mapaVeh = new Map(this.vehiculos.map(v => [Number(v.id), v.alias]));
      this.serviciosDisponibles.forEach(s => {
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

      const modal = new Modal(document.body, { titulo: 'Asociar a un servicio', contenido });
      modal.crear();
      this.modales.push(modal);
      this.escuchar(confirmar, 'click', async () => {
        try {
          await Repuestos.asociarAServicio(this.partId, Number(select.value));
          modal.cerrar();
          this.notificar('Repuesto asociado al servicio.', 'exito');
          this.cargar();
        } catch (error) {
          this.notificar(error && error.message ? error.message : 'No pudimos asociar el repuesto.', 'error');
        }
      });
      modal.abrir(disparador);
      return;
    }

    const modal = new Modal(document.body, { titulo: 'Asociar a un servicio', contenido });
    modal.crear();
    this.modales.push(modal);
    modal.abrir(disparador);
  }

  // Abre el formulario de edición dentro de un modal.
  abrirModalEditar(disparador) {
    const contenedor = document.createElement('div');
    let formVista = null;
    const modal = new Modal(document.body, {
      titulo: 'Editar repuesto',
      contenido: contenedor,
      alCerrar: () => {
        if (formVista) formVista.destruir();
      }
    });
    modal.crear();
    this.modales.push(modal);

    formVista = new VistaPartForm(contenedor, {
      id: this.partId,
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

  // Pide confirmación y elimina el repuesto.
  confirmarEliminar(disparador) {
    const detalle = this.servicio
      ? 'Este repuesto está asociado a un servicio. Al eliminarlo se retirará del servicio y se recalculará su costo total.'
      : 'Esta acción eliminará el repuesto de forma permanente.';

    const dialogo = new ConfirmDialog(document.body, {
      titulo: 'Eliminar repuesto',
      mensaje: '¿Seguro que deseas eliminar «' + this.repuesto.name + '»?',
      detalle,
      confirmarTexto: 'Eliminar',
      alConfirmar: async () => {
        try {
          await Repuestos.eliminar(this.partId);
          this.notificar('Repuesto eliminado.', 'exito');
          location.hash = '#/repuestos';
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

  // Limpia listeners, modales y nodos.
  destruir() {
    this.destruido = true;
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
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
