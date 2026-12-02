// Vista de Combustible (#67)
//
// Listado de cargas de combustible, totales del período (litros, costo y
// rendimiento promedio) e historial con cálculo de rendimiento tanque a tanque
// por carga. Permite registrar (también desde la ficha de un vehículo mediante
// el modal estático), editar, eliminar con confirmación y filtrar.
class VistaFuel {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props; // { vehicleId, toast }
    this.estado = {
      texto: '',
      desde: '',
      hasta: '',
      vehicleId: props.vehicleId != null ? String(props.vehicleId) : '',
      fullTank: ''
    };
    this.raiz = null;
    this.elementos = {};
    this.filtroBar = null;
    this.vehiculos = [];
    this.cargas = [];
    this.oyentes = [];
    this.modales = [];
    this.toastLocal = null;
    this.token = 0;
    this.destruido = false;
  }

  // Abre el modal para registrar una carga (usado también desde la ficha del vehículo).
  static abrirModalNueva(opciones = {}) {
    const vista = new VistaFuel(document.createElement('div'), {
      vehicleId: opciones.vehicleId,
      toast: opciones.toast
    });
    return vista.abrirModalCarga(null, opciones.disparador, {
      vehicleIdFijo: opciones.vehicleId,
      alGuardar: carga => {
        vista.destruir();
        if (typeof opciones.alGuardar === 'function') opciones.alGuardar(carga);
      },
      alCancelar: () => vista.destruir()
    });
  }

  // Crea la estructura base de la vista y carga los datos.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-combustible';
    raiz.setAttribute('aria-labelledby', 'combustible-titulo');

    const cabecera = document.createElement('div');
    cabecera.className = 'vista-cabecera';

    const titulo = document.createElement('h2');
    titulo.id = 'combustible-titulo';
    titulo.textContent = 'Combustible';

    const nueva = document.createElement('button');
    nueva.type = 'button';
    nueva.className = 'boton boton--primario';
    nueva.textContent = '+ Registrar carga';
    this.escuchar(nueva, 'click', () => this.abrirModalCarga(null, nueva));

    cabecera.append(titulo, nueva);
    raiz.appendChild(cabecera);

    const resumen = document.createElement('div');
    resumen.className = 'resumen-indicadores';
    raiz.appendChild(resumen);

    const filtrosContenedor = document.createElement('div');
    filtrosContenedor.className = 'combustible-filtros';
    raiz.appendChild(filtrosContenedor);

    const contenido = document.createElement('div');
    contenido.className = 'combustible-contenido';
    raiz.appendChild(contenido);

    this.raiz = raiz;
    this.elementos = { nueva, resumen, filtrosContenedor, contenido };
    this.contenedor.appendChild(raiz);
    this.cargar();
    return raiz;
  }

  // Carga vehículos y cargas desde IndexedDB.
  async cargar() {
    const token = ++this.token;
    Dom.limpiar(this.elementos.contenido);
    const carga = typeof LoadingState === 'function'
      ? new LoadingState(this.elementos.contenido, { texto: 'Cargando cargas de combustible…' })
      : null;
    if (carga) carga.crear();

    try {
      const [vehiculos, cargas] = await Promise.all([
        Vehiculos.listar(),
        FuelLogs.listar()
      ]);
      if (this.destruido || token !== this.token) return;

      this.vehiculos = vehiculos;
      this.cargas = cargas;

      this.construirFiltros();
      this.render();
    } catch (error) {
      if (this.destruido || token !== this.token) return;
      Dom.limpiar(this.elementos.contenido);
      if (typeof ErrorState === 'function') {
        const err = new ErrorState(this.elementos.contenido, {
          titulo: 'Error al cargar combustible',
          mensaje: error && error.message ? error.message : 'No pudimos leer las cargas.'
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
      textoPlaceholder: 'Estación, combustible, notas…',
      filtros: [
        {
          nombre: 'vehicleId',
          etiqueta: 'Vehículo',
          todosTexto: 'Todos',
          valor: this.estado.vehicleId,
          opciones: this.vehiculos.map(v => ({ valor: String(v.id), etiqueta: v.alias }))
        },
        {
          nombre: 'fullTank',
          etiqueta: 'Tipo de carga',
          todosTexto: 'Todas',
          valor: this.estado.fullTank,
          opciones: [
            { valor: 'true', etiqueta: 'Tanque lleno' },
            { valor: 'false', etiqueta: 'Carga parcial' }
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
      this.estado.fullTank = sel.fullTank || '';
      this.render();
    });
  }

  // Filtra las cargas según los criterios actuales.
  filtradas() {
    const filtros = {
      vehicleId: this.estado.vehicleId ? Number(this.estado.vehicleId) : null,
      desde: this.estado.desde ? this.estado.desde + 'T00:00:00' : null,
      hasta: this.estado.hasta ? this.estado.hasta + 'T23:59:59' : null,
      fullTank: this.estado.fullTank === '' ? null : this.estado.fullTank === 'true',
      texto: this.estado.texto
    };
    return this.cargas.filter(c => FuelLogs.coincide(c, filtros));
  }

  // Calcula los puntos de rendimiento agrupando por vehículo para no mezclar odómetros.
  calcularRendimientosPorCarga() {
    const porVehiculo = new Map();
    this.cargas.forEach(c => {
      const vid = Number(c.vehicleId);
      if (!porVehiculo.has(vid)) porVehiculo.set(vid, []);
      porVehiculo.get(vid).push(c);
    });

    const mapaPuntos = new Map();
    porVehiculo.forEach(lista => {
      const puntos = Rendimiento.calcularPuntos(lista);
      puntos.forEach(p => {
        if (p.cargaId != null) mapaPuntos.set(Number(p.cargaId), p);
      });
    });
    return mapaPuntos;
  }

  // Calcula el rendimiento promedio ponderado para las cargas filtradas.
  calcularPromedioFiltrado(filtradas, mapaPuntos) {
    let distanciaTotal = 0;
    let litrosTotales = 0;
    filtradas.forEach(c => {
      const punto = mapaPuntos.get(Number(c.id));
      if (punto && punto.esValido) {
        distanciaTotal += punto.distanciaKm;
        litrosTotales += punto.litros;
      }
    });
    if (distanciaTotal <= 0 || litrosTotales <= 0) return null;
    const res = distanciaTotal / litrosTotales;
    return Number.isFinite(res) ? res : null;
  }

  // Pinta los totales del período y el historial de cargas.
  render() {
    const filtradas = this.filtradas();
    const mapaPuntos = this.calcularRendimientosPorCarga();
    this.pintarTotales(filtradas, mapaPuntos);

    const cont = this.elementos.contenido;
    Dom.limpiar(cont);

    if (this.cargas.length === 0) {
      if (typeof EmptyState === 'function') {
        const vacio = new EmptyState(cont, {
          titulo: 'Sin cargas registradas',
          mensaje: 'Registra tus cargas de combustible para llevar el control de gastos y rendimiento.',
          accionTexto: 'Registrar primera carga'
        });
        const nodo = vacio.crear();
        this.escuchar(nodo, 'accion', () => this.abrirModalCarga(null, nodo));
      }
      return;
    }

    if (filtradas.length === 0) {
      if (typeof EmptyState === 'function') {
        const vacio = new EmptyState(cont, {
          titulo: 'Sin coincidencias',
          mensaje: 'Ninguna carga coincide con los filtros actuales.'
        });
        vacio.crear();
      }
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'lista-registros';
    const mapaVeh = new Map(this.vehiculos.map(v => [Number(v.id), v.alias]));
    filtradas.forEach(c => ul.appendChild(this.crearFilaCarga(c, mapaVeh, mapaPuntos.get(Number(c.id)))));
    cont.appendChild(ul);
  }

  // Pinta las tarjetas de totales del período.
  pintarTotales(filtradas, mapaPuntos) {
    const cont = this.elementos.resumen;
    Dom.limpiar(cont);

    const totalLitros = filtradas.reduce((s, c) => s + (Number(c.liters) || 0), 0);
    const totalGasto = Dinero.sumar(filtradas.map(c => c.totalCost));
    const promedioPrecio = totalLitros > 0 ? Dinero.redondear(totalGasto / totalLitros) : 0;
    const promedioRend = this.calcularPromedioFiltrado(filtradas, mapaPuntos);

    cont.append(
      this.crearIndicador('Cargas', String(filtradas.length)),
      this.crearIndicador('Litros del período', Dinero.formatearNumero(totalLitros, 2) + ' L'),
      this.crearIndicador('Costo del período', Dinero.formatear(totalGasto), 'destacado'),
      this.crearIndicador('Precio promedio / L', totalLitros > 0 ? Dinero.formatear(promedioPrecio) : '—'),
      this.crearIndicador('Rendimiento promedio', Rendimiento.formatear(promedioRend, 'km/l'), 'informativo')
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

  // Crea una fila del historial de cargas con su rendimiento.
  crearFilaCarga(c, mapaVeh, punto) {
    const li = document.createElement('li');
    li.className = 'registro-item';

    const info = document.createElement('div');
    info.className = 'registro-item__cuerpo';

    const tituloFila = document.createElement('div');
    tituloFila.className = 'registro-item__titulo-fila';

    const titulo = document.createElement('strong');
    titulo.className = 'registro-item__titulo';
    const alias = mapaVeh.get(Number(c.vehicleId)) || 'Vehículo';
    titulo.textContent = alias + ' · ' + Dinero.formatearNumero(c.liters, 2) + ' L';

    const insignia = document.createElement('span');
    insignia.className = 'estado-insignia ' + (c.fullTank ? 'estado-insignia--exito' : 'estado-insignia--neutro');
    insignia.textContent = c.fullTank ? 'Tanque lleno' : 'Parcial';

    const rendInsignia = document.createElement('span');
    rendInsignia.className = 'estado-insignia estado-insignia--info';
    rendInsignia.textContent = punto && punto.esValido
      ? Rendimiento.formatear(punto.kmPorLitro, 'km/l')
      : (c.fullTank ? 'Base: —' : 'Sin cálculo');

    tituloFila.append(titulo, insignia, rendInsignia);

    const meta = document.createElement('p');
    meta.className = 'registro-item__meta';
    const partes = [
      Dinero.formatearFecha(c.date),
      Odometro.formatear(c.odometer)
    ];
    if (c.gasStation) partes.push(c.gasStation);
    if (c.fuelType) partes.push(Enums.etiquetaDe(Enums.combustibles, c.fuelType));
    if (punto && punto.esValido) {
      partes.push('Tramo: ' + Odometro.formatear(punto.distanciaKm));
    }
    meta.textContent = partes.join(' · ');

    info.append(tituloFila, meta);

    const importe = document.createElement('div');
    importe.className = 'registro-item__importe';
    const total = document.createElement('strong');
    total.className = 'registro-item__costo';
    total.textContent = Dinero.formatear(c.totalCost);
    const unit = document.createElement('span');
    unit.className = 'registro-item__sub';
    unit.textContent = Dinero.formatear(c.unitPrice) + ' / L';
    importe.append(total, unit);

    const acciones = document.createElement('div');
    acciones.className = 'registro-item__acciones';

    const btnEditar = document.createElement('button');
    btnEditar.type = 'button';
    btnEditar.className = 'boton boton--pequeno boton--secundario';
    btnEditar.textContent = 'Editar';
    this.escuchar(btnEditar, 'click', () => this.abrirModalCarga(c, btnEditar));

    const btnEliminar = document.createElement('button');
    btnEliminar.type = 'button';
    btnEliminar.className = 'boton boton--pequeno boton--peligro';
    btnEliminar.textContent = 'Eliminar';
    this.escuchar(btnEliminar, 'click', () => this.confirmarEliminar(c, btnEliminar));

    acciones.append(btnEditar, btnEliminar);
    li.append(info, importe, acciones);
    return li;
  }

  // Abre el modal para crear o editar una carga de combustible.
  async abrirModalCarga(cargaExistente, disparador, opcionesExtra = {}) {
    if (this.vehiculos.length === 0) {
      this.vehiculos = await Vehiculos.listar();
    }

    const unidadDist = Prefs.obtener('distanceUnit') || 'km';
    const esEdicion = Boolean(cargaExistente);
    const c = cargaExistente || {};
    const hoy = new Date().toISOString().slice(0, 10);

    const form = document.createElement('form');
    form.className = 'formulario';
    form.noValidate = true;

    const errorCaja = document.createElement('div');
    errorCaja.className = 'formulario__error';
    errorCaja.setAttribute('role', 'alert');
    errorCaja.hidden = true;
    form.appendChild(errorCaja);

    if (this.vehiculos.length === 0) {
      const aviso = document.createElement('p');
      aviso.textContent = 'Primero debes registrar al menos un vehículo para poder cargar combustible.';
      form.appendChild(aviso);
      const modalVacio = new Modal(document.body, { titulo: 'Registrar carga', contenido: form });
      modalVacio.crear();
      this.modales.push(modalVacio);
      modalVacio.abrir(disparador);
      return modalVacio;
    }

    const rejilla = document.createElement('div');
    rejilla.className = 'formulario__rejilla';

    // Vehículo
    const vehicleInicial = c.vehicleId != null
      ? String(c.vehicleId)
      : (opcionesExtra.vehicleIdFijo != null ? String(opcionesExtra.vehicleIdFijo) : (this.estado.vehicleId || String(this.vehiculos[0].id)));
    const campoVeh = this.crearCampoSelect(
      'fuel-vehicle',
      'Vehículo *',
      this.vehiculos.map(v => ({ valor: String(v.id), etiqueta: v.alias })),
      vehicleInicial
    );
    if (opcionesExtra.vehicleIdFijo != null) campoVeh.control.disabled = true;
    rejilla.appendChild(campoVeh.contenedor);

    // Fecha
    const fechaVal = c.date ? String(c.date).slice(0, 10) : hoy;
    const campoFecha = this.crearCampo('fuel-date', 'Fecha *', 'date', fechaVal, { required: true });
    rejilla.appendChild(campoFecha.contenedor);

    // Odómetro (en la unidad preferida)
    const odoInicial = c.odometer != null
      ? Math.round(Odometro.convertir(c.odometer, unidadDist))
      : (() => {
          const v = this.vehiculos.find(item => String(item.id) === vehicleInicial);
          return v ? Math.round(Odometro.convertir(v.currentOdometer, unidadDist)) : 0;
        })();
    const campoOdo = this.crearCampo(
      'fuel-odo',
      'Odómetro (' + unidadDist + ') *',
      'number',
      String(odoInicial),
      { min: 0, step: '1', required: true }
    );
    rejilla.appendChild(campoOdo.contenedor);

    // Litros
    const campoLitros = this.crearCampo(
      'fuel-liters',
      'Litros *',
      'number',
      c.liters != null ? String(c.liters) : '',
      { min: 0.01, step: '0.01', required: true, placeholder: 'Ej. 35.5' }
    );
    rejilla.appendChild(campoLitros.contenedor);

    // Precio unitario
    const campoPrecio = this.crearCampo(
      'fuel-price',
      'Precio por litro',
      'number',
      c.unitPrice != null ? String(c.unitPrice) : '0',
      { min: 0, step: '0.01' }
    );
    rejilla.appendChild(campoPrecio.contenedor);

    // Costo total
    const totalInicial = c.totalCost != null
      ? c.totalCost
      : Dinero.redondear((Number(c.liters) || 0) * (Number(c.unitPrice) || 0));
    const campoTotal = this.crearCampo(
      'fuel-total',
      'Costo total',
      'number',
      String(totalInicial),
      { min: 0, step: '0.01' }
    );
    rejilla.appendChild(campoTotal.contenedor);

    // Estación
    const campoEstacion = this.crearCampo(
      'fuel-station',
      'Estación de servicio',
      'text',
      c.gasStation || '',
      { placeholder: 'Ej. Shell Centro' }
    );
    rejilla.appendChild(campoEstacion.contenedor);

    // Tipo de combustible
    const campoTipo = this.crearCampoSelect(
      'fuel-type',
      'Combustible',
      [{ valor: '', etiqueta: 'Sin especificar' }].concat(Enums.combustibles),
      c.fuelType || ''
    );
    rejilla.appendChild(campoTipo.contenedor);

    form.appendChild(rejilla);

    // Checkbox tanque lleno
    const checkWrap = document.createElement('label');
    checkWrap.className = 'formulario__checkbox';
    const checkLleno = document.createElement('input');
    checkLleno.type = 'checkbox';
    checkLleno.checked = c.fullTank !== false;
    const checkTexto = document.createElement('span');
    checkTexto.textContent = 'Tanque lleno (necesario para calcular rendimiento tanque a tanque)';
    checkWrap.append(checkLleno, checkTexto);
    form.appendChild(checkWrap);

    // Notas
    const campoNotas = this.crearCampoTextarea('fuel-notes', 'Notas', c.notes || '');
    form.appendChild(campoNotas.contenedor);

    // Acciones
    const acciones = document.createElement('div');
    acciones.className = 'formulario__acciones';
    const cancelar = document.createElement('button');
    cancelar.type = 'button';
    cancelar.className = 'boton boton--secundario';
    cancelar.textContent = 'Cancelar';
    const guardar = document.createElement('button');
    guardar.type = 'submit';
    guardar.className = 'boton boton--primario';
    guardar.textContent = esEdicion ? 'Guardar cambios' : 'Registrar carga';
    acciones.append(cancelar, guardar);
    form.appendChild(acciones);

    let totalManual = esEdicion && Number(c.totalCost) !== Dinero.redondear((Number(c.liters) || 0) * (Number(c.unitPrice) || 0));

    const modal = new Modal(document.body, {
      titulo: esEdicion ? 'Editar carga de combustible' : 'Registrar carga de combustible',
      contenido: form,
      alCerrar: () => {
        if (typeof opcionesExtra.alCancelar === 'function') opcionesExtra.alCancelar();
      }
    });
    modal.crear();
    this.modales.push(modal);

    const recalcular = () => {
      if (totalManual) return;
      const l = Math.max(0, Number(campoLitros.control.value) || 0);
      const p = Math.max(0, Number(campoPrecio.control.value) || 0);
      campoTotal.control.value = String(Dinero.redondear(l * p));
    };

    this.escuchar(campoLitros.control, 'input', recalcular);
    this.escuchar(campoPrecio.control, 'input', recalcular);
    this.escuchar(campoTotal.control, 'input', () => { totalManual = true; });
    this.escuchar(cancelar, 'click', () => modal.cerrar());

    this.escuchar(form, 'submit', async evento => {
      evento.preventDefault();
      errorCaja.hidden = true;
      const odoIngresado = Number(campoOdo.control.value) || 0;
      const odoKm = unidadDist === 'mi'
        ? Math.round(Odometro.aKilometros(odoIngresado))
        : Math.floor(odoIngresado);

      const datos = {
        vehicleId: Number(campoVeh.control.value),
        date: campoFecha.control.value ? campoFecha.control.value + 'T12:00:00' : '',
        odometer: odoKm,
        liters: Number(campoLitros.control.value) || 0,
        unitPrice: Number(campoPrecio.control.value) || 0,
        totalCost: Number(campoTotal.control.value),
        fullTank: checkLleno.checked,
        gasStation: campoEstacion.control.value,
        fuelType: campoTipo.control.value,
        notes: campoNotas.control.value
      };

      guardar.disabled = true;
      try {
        const guardada = esEdicion
          ? await FuelLogs.actualizar(c.id, datos)
          : await FuelLogs.crear(datos);
        modal.cerrar();
        this.notificar(esEdicion ? 'Carga actualizada.' : 'Carga registrada.', 'exito');
        if (typeof opcionesExtra.alGuardar === 'function') {
          opcionesExtra.alGuardar(guardada);
        } else {
          this.cargar();
        }
      } catch (error) {
        errorCaja.textContent = error && error.message ? error.message : 'No pudimos guardar la carga.';
        errorCaja.hidden = false;
      } finally {
        guardar.disabled = false;
      }
    });

    modal.abrir(disparador);
    return modal;
  }

  // Pide confirmación y elimina una carga.
  confirmarEliminar(carga, disparador) {
    const dialogo = new ConfirmDialog(document.body, {
      titulo: 'Eliminar carga de combustible',
      mensaje: '¿Seguro que deseas eliminar esta carga del ' + Dinero.formatearFecha(carga.date) + '?',
      detalle: 'Esta acción eliminará la carga de forma permanente y puede afectar el cálculo de rendimiento del tramo siguiente.',
      confirmarTexto: 'Eliminar',
      alConfirmar: async () => {
        try {
          await FuelLogs.eliminar(carga.id);
          this.notificar('Carga eliminada.', 'exito');
          this.cargar();
        } catch (error) {
          this.notificar(error && error.message ? error.message : 'No pudimos eliminar la carga.', 'error');
        }
      }
    });
    dialogo.crear();
    this.modales.push(dialogo);
    dialogo.abrir(disparador);
  }

  // Crea un campo de entrada genérico.
  crearCampo(id, etiquetaTexto, tipo, valor, opts = {}) {
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__campo';
    const etiqueta = document.createElement('label');
    etiqueta.className = 'formulario__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = etiquetaTexto;
    const control = document.createElement('input');
    control.id = id;
    control.type = tipo;
    control.className = 'formulario__control';
    control.value = valor != null ? String(valor) : '';
    if (opts.min !== undefined) control.min = String(opts.min);
    if (opts.step !== undefined) control.step = String(opts.step);
    if (opts.required) control.required = true;
    if (opts.placeholder) control.placeholder = opts.placeholder;
    contenedor.append(etiqueta, control);
    return { contenedor, control };
  }

  // Crea un selector.
  crearCampoSelect(id, etiquetaTexto, opciones, valor) {
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__campo';
    const etiqueta = document.createElement('label');
    etiqueta.className = 'formulario__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = etiquetaTexto;
    const control = document.createElement('select');
    control.id = id;
    control.className = 'formulario__control';
    (opciones || []).forEach(op => {
      const item = document.createElement('option');
      item.value = op.valor;
      item.textContent = op.etiqueta;
      control.appendChild(item);
    });
    if (valor != null) control.value = String(valor);
    contenedor.append(etiqueta, control);
    return { contenedor, control };
  }

  // Crea un textarea.
  crearCampoTextarea(id, etiquetaTexto, valor) {
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__campo';
    const etiqueta = document.createElement('label');
    etiqueta.className = 'formulario__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = etiquetaTexto;
    const control = document.createElement('textarea');
    control.id = id;
    control.className = 'formulario__control';
    control.rows = 2;
    control.value = valor || '';
    contenedor.append(etiqueta, control);
    return { contenedor, control };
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
