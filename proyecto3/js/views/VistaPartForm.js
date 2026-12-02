// Formulario de alta y edición de repuestos (#66)
//
// Funciona tanto como vista independiente (rutas #/repuestos/nuevo y
// #/repuestos/:id/editar) como dentro de un modal (por ejemplo, al registrar
// un repuesto directamente desde un servicio).
class VistaPartForm {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props; // { id, serviceId, vehicleId, modal, alGuardar, alCancelar, toast }
    this.partId = props.id != null ? Number(props.id) : null;
    this.serviceIdFijo = props.serviceId != null ? Number(props.serviceId) : null;
    this.raiz = null;
    this.form = null;
    this.campos = {};
    this.errorCaja = null;
    this.totalEditadoManual = false;
    this.vehiculos = [];
    this.servicios = [];
    this.repuestoActual = null;
    this.servicioActual = null;
    this.oyentes = [];
    this.token = 0;
    this.destruido = false;
    this.toastLocal = null;
  }

  // Crea la estructura del formulario y carga los datos necesarios.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = this.props.modal ? 'form-repuesto form-repuesto--modal' : 'vista-repuesto-form';
    raiz.setAttribute('aria-labelledby', 'repuesto-form-titulo');

    if (!this.props.modal) {
      const cabecera = document.createElement('div');
      cabecera.className = 'vista-cabecera';

      const volver = document.createElement('a');
      volver.className = 'boton boton--secundario';
      volver.href = this.partId ? '#/repuestos/' + this.partId : '#/repuestos';
      volver.textContent = '← Volver';

      const titulo = document.createElement('h2');
      titulo.id = 'repuesto-form-titulo';
      titulo.textContent = this.partId ? 'Editar repuesto' : 'Nuevo repuesto';

      cabecera.append(titulo, volver);
      raiz.appendChild(cabecera);
    }

    const cuerpo = document.createElement('div');
    cuerpo.className = 'repuesto-form__cuerpo';
    raiz.appendChild(cuerpo);

    this.raiz = raiz;
    this.cuerpo = cuerpo;
    this.contenedor.appendChild(raiz);
    this.cargar();
    return raiz;
  }

  // Carga vehículos, servicios y (si edita) el repuesto existente.
  async cargar() {
    const token = ++this.token;
    Dom.limpiar(this.cuerpo);
    const carga = typeof LoadingState === 'function' ? new LoadingState(this.cuerpo, { texto: 'Cargando formulario…' }) : null;
    if (carga) carga.crear();

    try {
      const promesas = [
        Vehiculos.listar(),
        DB.todos('services'),
        this.partId ? Repuestos.obtener(this.partId) : Promise.resolve(null),
        this.partId ? Repuestos.servicioDe(this.partId) : Promise.resolve(null)
      ];
      const [vehiculos, servicios, repuesto, servicioAsoc] = await Promise.all(promesas);
      if (this.destruido || token !== this.token) return;

      if (this.partId && !repuesto) {
        this.mostrarErrorCarga('No encontramos el repuesto solicitado.');
        return;
      }

      this.vehiculos = vehiculos;
      this.servicios = servicios.sort((a, b) => (a.date < b.date ? 1 : -1));
      this.repuestoActual = repuesto;
      this.servicioActual = servicioAsoc;

      Dom.limpiar(this.cuerpo);
      this.pintarFormulario();
    } catch (error) {
      if (this.destruido || token !== this.token) return;
      this.mostrarErrorCarga(error && error.message ? error.message : 'No pudimos cargar los datos.');
    }
  }

  // Muestra estado de error con reintento.
  mostrarErrorCarga(mensaje) {
    Dom.limpiar(this.cuerpo);
    if (typeof ErrorState === 'function') {
      const err = new ErrorState(this.cuerpo, {
        titulo: 'Error al cargar',
        mensaje
      });
      const nodo = err.crear();
      this.escuchar(nodo, 'reintentar', () => this.cargar());
    } else {
      const p = document.createElement('p');
      p.textContent = mensaje;
      this.cuerpo.appendChild(p);
    }
  }

  // Construye los campos del formulario.
  pintarFormulario() {
    const r = this.repuestoActual || {};
    const hoy = new Date().toISOString().slice(0, 10);

    const form = document.createElement('form');
    form.className = 'formulario';
    form.noValidate = true;

    this.errorCaja = document.createElement('div');
    this.errorCaja.className = 'formulario__error';
    this.errorCaja.setAttribute('role', 'alert');
    this.errorCaja.hidden = true;
    form.appendChild(this.errorCaja);

    const rejilla = document.createElement('div');
    rejilla.className = 'formulario__rejilla';

    // Nombre (obligatorio)
    const nombre = this.crearCampoTexto('name', 'Nombre del repuesto *', r.name || '', {
      required: true,
      maxLength: 60,
      placeholder: 'Ej. Filtro de aceite'
    });
    rejilla.appendChild(nombre.contenedor);

    // Categoría
    const opcionesCat = [{ valor: '', etiqueta: 'Sin categoría' }].concat(Enums.categoriasRepuesto);
    const categoria = this.crearCampoSelect('category', 'Categoría', opcionesCat, r.category || '');
    rejilla.appendChild(categoria.contenedor);

    // Vehículo
    const opcionesVeh = [{ valor: '', etiqueta: 'Sin vehículo asignado' }].concat(
      this.vehiculos.map(v => ({ valor: String(v.id), etiqueta: v.alias + (v.plate ? ' (' + v.plate + ')' : '') }))
    );
    let vehicleInicial = r.vehicleId != null ? String(r.vehicleId) : (this.props.vehicleId != null ? String(this.props.vehicleId) : '');
    if (this.serviceIdFijo) {
      const srvFijo = this.servicios.find(s => Number(s.id) === this.serviceIdFijo);
      if (srvFijo) vehicleInicial = String(srvFijo.vehicleId);
    }
    const vehiculo = this.crearCampoSelect('vehicleId', 'Vehículo', opcionesVeh, vehicleInicial);
    if (this.serviceIdFijo) vehiculo.control.disabled = true;
    rejilla.appendChild(vehiculo.contenedor);

    // Servicio asociado (solo si no viene fijado por modal de servicio)
    if (!this.serviceIdFijo) {
      const servicioInicial = this.servicioActual ? String(this.servicioActual.id) : '';
      const servicio = this.crearCampoSelect('serviceId', 'Servicio asociado', [], servicioInicial);
      rejilla.appendChild(servicio.contenedor);
      this.campos.serviceId = servicio.control;
    }

    // Número de parte
    const partNumber = this.crearCampoTexto('partNumber', 'Número de parte', r.partNumber || '', {
      maxLength: 40,
      placeholder: 'Ej. OF-1234'
    });
    rejilla.appendChild(partNumber.contenedor);

    // Marca
    const brand = this.crearCampoTexto('brand', 'Marca', r.brand || '', {
      maxLength: 40,
      placeholder: 'Ej. Bosch'
    });
    rejilla.appendChild(brand.contenedor);

    // Proveedor
    const supplier = this.crearCampoTexto('supplier', 'Proveedor', r.supplier || '', {
      maxLength: 60,
      placeholder: 'Ej. Repuestos Central'
    });
    rejilla.appendChild(supplier.contenedor);

    // Fecha
    const fechaVal = r.date ? String(r.date).slice(0, 10) : hoy;
    const fecha = this.crearCampoTexto('date', 'Fecha *', fechaVal, {
      type: 'date',
      required: true
    });
    rejilla.appendChild(fecha.contenedor);

    // Costo unitario
    const unitCost = this.crearCampoNumero('unitCost', 'Costo unitario', r.unitCost != null ? r.unitCost : 0, {
      min: 0,
      step: '0.01'
    });
    rejilla.appendChild(unitCost.contenedor);

    // Cantidad
    const quantity = this.crearCampoNumero('quantity', 'Cantidad', r.quantity != null ? r.quantity : 1, {
      min: 1,
      step: '1'
    });
    rejilla.appendChild(quantity.contenedor);

    // Costo total
    const totalInicial = r.totalCost != null
      ? r.totalCost
      : Dinero.redondear((Number(unitCost.control.value) || 0) * (Number(quantity.control.value) || 1));
    const totalCost = this.crearCampoNumero('totalCost', 'Costo total', totalInicial, {
      min: 0,
      step: '0.01'
    });
    rejilla.appendChild(totalCost.contenedor);

    form.appendChild(rejilla);

    // Notas
    const notas = this.crearCampoTextarea('notes', 'Notas', r.notes || '', {
      rows: 3,
      placeholder: 'Observaciones adicionales…'
    });
    form.appendChild(notas.contenedor);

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
    guardar.textContent = this.partId ? 'Guardar cambios' : 'Registrar repuesto';

    acciones.append(cancelar, guardar);
    form.appendChild(acciones);

    this.form = form;
    this.campos = Object.assign(this.campos, {
      name: nombre.control,
      category: categoria.control,
      vehicleId: vehiculo.control,
      partNumber: partNumber.control,
      brand: brand.control,
      supplier: supplier.control,
      date: fecha.control,
      unitCost: unitCost.control,
      quantity: quantity.control,
      totalCost: totalCost.control,
      notes: notas.control,
      guardar,
      cancelar
    });

    if (this.repuestoActual) {
      const calculado = Dinero.redondear((Number(r.unitCost) || 0) * (Number(r.quantity) || 1));
      this.totalEditadoManual = Number(r.totalCost) !== calculado;
    }

    if (this.campos.serviceId) {
      this.actualizarOpcionesServicios(this.servicioActual ? String(this.servicioActual.id) : '');
    }

    this.cuerpo.appendChild(form);
    this.configurarEventos();
  }

  // Actualiza las opciones del selector de servicio según el vehículo elegido.
  actualizarOpcionesServicios(valorSeleccionado) {
    const select = this.campos.serviceId;
    if (!select) return;
    const vid = this.campos.vehicleId ? this.campos.vehicleId.value : '';
    const previo = valorSeleccionado !== undefined ? valorSeleccionado : select.value;

    Dom.limpiar(select);
    const ninguno = document.createElement('option');
    ninguno.value = '';
    ninguno.textContent = 'Sin servicio (pendiente)';
    select.appendChild(ninguno);

    const mapaVeh = new Map(this.vehiculos.map(v => [Number(v.id), v.alias]));
    const filtrados = this.servicios.filter(s => !vid || Number(s.vehicleId) === Number(vid));
    filtrados.forEach(s => {
      const op = document.createElement('option');
      op.value = String(s.id);
      const alias = mapaVeh.get(Number(s.vehicleId)) || 'Vehículo';
      const desc = s.description || Enums.etiquetaDe(Enums.categoriasServicio, s.category) || 'Servicio';
      op.textContent = Dinero.formatearFecha(s.date) + ' · ' + alias + ' — ' + desc;
      select.appendChild(op);
    });

    if (previo && Array.from(select.options).some(o => o.value === String(previo))) {
      select.value = String(previo);
    }
  }

  // Registra los eventos de cálculo, cambio de vehículo, cancelar y envío.
  configurarEventos() {
    const recalcularTotal = () => {
      if (this.totalEditadoManual) return;
      const u = Math.max(0, Number(this.campos.unitCost.value) || 0);
      const q = Math.max(1, Number(this.campos.quantity.value) || 1);
      this.campos.totalCost.value = String(Dinero.redondear(u * q));
    };

    this.escuchar(this.campos.unitCost, 'input', recalcularTotal);
    this.escuchar(this.campos.quantity, 'input', recalcularTotal);
    this.escuchar(this.campos.totalCost, 'input', () => {
      this.totalEditadoManual = true;
    });

    if (this.campos.serviceId) {
      this.escuchar(this.campos.vehicleId, 'change', () => {
        this.actualizarOpcionesServicios();
      });
      this.escuchar(this.campos.serviceId, 'change', () => {
        const sid = this.campos.serviceId.value;
        if (!sid) return;
        const srv = this.servicios.find(s => Number(s.id) === Number(sid));
        if (srv && !this.campos.vehicleId.value) {
          this.campos.vehicleId.value = String(srv.vehicleId);
          this.actualizarOpcionesServicios(sid);
        }
      });
    }

    this.escuchar(this.campos.cancelar, 'click', () => {
      if (typeof this.props.alCancelar === 'function') {
        this.props.alCancelar();
      } else {
        location.hash = this.partId ? '#/repuestos/' + this.partId : '#/repuestos';
      }
    });

    this.escuchar(this.form, 'submit', evento => {
      evento.preventDefault();
      this.guardar();
    });
  }

  // Valida y persiste el repuesto en IndexedDB.
  async guardar() {
    this.ocultarError();
    const datos = {
      name: this.campos.name.value,
      category: this.campos.category.value,
      vehicleId: this.campos.vehicleId.value ? Number(this.campos.vehicleId.value) : null,
      partNumber: this.campos.partNumber.value,
      brand: this.campos.brand.value,
      supplier: this.campos.supplier.value,
      date: this.campos.date.value ? this.campos.date.value + 'T12:00:00' : '',
      unitCost: Number(this.campos.unitCost.value) || 0,
      quantity: Math.max(1, Number(this.campos.quantity.value) || 1),
      totalCost: Number(this.campos.totalCost.value),
      notes: this.campos.notes.value
    };

    const serviceIdElegido = this.serviceIdFijo != null
      ? this.serviceIdFijo
      : (this.campos.serviceId && this.campos.serviceId.value ? Number(this.campos.serviceId.value) : null);

    this.campos.guardar.disabled = true;
    try {
      let guardado;
      if (this.partId) {
        const prevServiceId = this.servicioActual ? Number(this.servicioActual.id) : null;
        if (prevServiceId && prevServiceId !== serviceIdElegido) {
          await Repuestos.desasociarDeServicio(prevServiceId, this.partId);
        }
        guardado = await Repuestos.actualizar(this.partId, datos);
        if (serviceIdElegido && serviceIdElegido !== prevServiceId) {
          await Repuestos.asociarAServicio(this.partId, serviceIdElegido);
        }
      } else {
        guardado = await Repuestos.crear(datos, serviceIdElegido);
      }

      this.notificar(this.partId ? 'Repuesto actualizado.' : 'Repuesto registrado.', 'exito');
      if (typeof this.props.alGuardar === 'function') {
        this.props.alGuardar(guardado);
      } else {
        location.hash = '#/repuestos/' + guardado.id;
      }
    } catch (error) {
      this.mostrarError(error && error.message ? error.message : 'No pudimos guardar el repuesto.');
    } finally {
      if (!this.destruido && this.campos.guardar) this.campos.guardar.disabled = false;
    }
  }

  // Muestra un error de validación en el formulario.
  mostrarError(mensaje) {
    if (!this.errorCaja) return;
    this.errorCaja.textContent = mensaje;
    this.errorCaja.hidden = false;
  }

  // Oculta el error de validación.
  ocultarError() {
    if (!this.errorCaja) return;
    this.errorCaja.textContent = '';
    this.errorCaja.hidden = true;
  }

  // Emite un aviso Toast si está disponible.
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

  // Crea un campo de texto o fecha con su etiqueta.
  crearCampoTexto(nombre, etiquetaTexto, valor, opts = {}) {
    const id = 'rep-form-' + nombre;
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__campo';

    const etiqueta = document.createElement('label');
    etiqueta.className = 'formulario__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = etiquetaTexto;

    const control = document.createElement('input');
    control.id = id;
    control.name = nombre;
    control.type = opts.type || 'text';
    control.className = 'formulario__control';
    control.value = valor || '';
    if (opts.required) control.required = true;
    if (opts.maxLength) control.maxLength = opts.maxLength;
    if (opts.placeholder) control.placeholder = opts.placeholder;

    contenedor.append(etiqueta, control);
    return { contenedor, control };
  }

  // Crea un campo numérico con su etiqueta.
  crearCampoNumero(nombre, etiquetaTexto, valor, opts = {}) {
    const id = 'rep-form-' + nombre;
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__campo';

    const etiqueta = document.createElement('label');
    etiqueta.className = 'formulario__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = etiquetaTexto;

    const control = document.createElement('input');
    control.id = id;
    control.name = nombre;
    control.type = 'number';
    control.className = 'formulario__control';
    control.value = valor != null ? String(valor) : '0';
    if (opts.min !== undefined) control.min = String(opts.min);
    if (opts.step !== undefined) control.step = String(opts.step);

    contenedor.append(etiqueta, control);
    return { contenedor, control };
  }

  // Crea un selector con su etiqueta.
  crearCampoSelect(nombre, etiquetaTexto, opciones, valor) {
    const id = 'rep-form-' + nombre;
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__campo';

    const etiqueta = document.createElement('label');
    etiqueta.className = 'formulario__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = etiquetaTexto;

    const control = document.createElement('select');
    control.id = id;
    control.name = nombre;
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

  // Crea un campo de texto multilínea.
  crearCampoTextarea(nombre, etiquetaTexto, valor, opts = {}) {
    const id = 'rep-form-' + nombre;
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__campo';

    const etiqueta = document.createElement('label');
    etiqueta.className = 'formulario__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = etiquetaTexto;

    const control = document.createElement('textarea');
    control.id = id;
    control.name = nombre;
    control.className = 'formulario__control';
    control.rows = opts.rows || 3;
    control.value = valor || '';
    if (opts.placeholder) control.placeholder = opts.placeholder;

    contenedor.append(etiqueta, control);
    return { contenedor, control };
  }

  // Registra un listener para limpiarlo al destruir.
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Libera listeners y nodos creados.
  destruir() {
    this.destruido = true;
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.toastLocal) {
      this.toastLocal.destruir();
      this.toastLocal = null;
    }
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
