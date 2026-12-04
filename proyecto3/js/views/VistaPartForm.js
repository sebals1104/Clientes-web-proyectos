// Formulario de alta y edición de repuestos del inventario (#66)
//
// Funciona como vista independiente (#/part/new y #/part/:id) y dentro de un
// modal. Un repuesto es global: define costo unitario, stock actual y stock
// mínimo; no se asocia a vehículos ni a servicios.
class VistaPartForm {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props; // { id, modal, alGuardar, alCancelar, toast }
    this.partId = props.id != null ? Number(props.id) : null;
    this.raiz = null;
    this.form = null;
    this.campos = {};
    this.errorCaja = null;
    this.repuestoActual = null;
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
      volver.href = this.partId ? '#/part/' + this.partId : '#/parts';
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

  // Carga el repuesto existente cuando se edita.
  async cargar() {
    const token = ++this.token;
    Dom.limpiar(this.cuerpo);
    const carga = typeof LoadingState === 'function' ? new LoadingState(this.cuerpo, { texto: 'Cargando formulario…' }) : null;
    if (carga) carga.crear();

    try {
      const repuesto = this.partId ? await Repuestos.obtener(this.partId) : null;
      if (this.destruido || token !== this.token) return;

      if (this.partId && !repuesto) {
        this.mostrarErrorCarga('No encontramos el repuesto solicitado.');
        return;
      }

      this.repuestoActual = repuesto;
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

    // Costo unitario
    const unitCost = this.crearCampoNumero('unitCost', 'Costo unitario', r.unitCost != null ? r.unitCost : 0, {
      min: 0,
      step: '0.01'
    });
    rejilla.appendChild(unitCost.contenedor);

    // Stock actual
    const stock = this.crearCampoNumero('stock', 'Stock actual', r.stock != null ? r.stock : 0, {
      min: 0,
      step: '1'
    });
    rejilla.appendChild(stock.contenedor);

    // Stock mínimo
    const minStock = this.crearCampoNumero('minStock', 'Stock mínimo', r.minStock != null ? r.minStock : 0, {
      min: 0,
      step: '1'
    });
    rejilla.appendChild(minStock.contenedor);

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
    this.campos = {
      name: nombre.control,
      category: categoria.control,
      partNumber: partNumber.control,
      brand: brand.control,
      supplier: supplier.control,
      unitCost: unitCost.control,
      stock: stock.control,
      minStock: minStock.control,
      notes: notas.control,
      guardar,
      cancelar
    };

    this.cuerpo.appendChild(form);
    this.configurarEventos();
  }

  // Registra los eventos de cancelar y envío.
  configurarEventos() {
    this.escuchar(this.campos.cancelar, 'click', () => {
      if (typeof this.props.alCancelar === 'function') {
        this.props.alCancelar();
      } else {
        location.hash = this.partId ? '#/part/' + this.partId : '#/parts';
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
      partNumber: this.campos.partNumber.value,
      brand: this.campos.brand.value,
      supplier: this.campos.supplier.value,
      unitCost: Number(this.campos.unitCost.value) || 0,
      stock: Math.max(0, Math.floor(Number(this.campos.stock.value) || 0)),
      minStock: Math.max(0, Math.floor(Number(this.campos.minStock.value) || 0)),
      notes: this.campos.notes.value
    };

    this.campos.guardar.disabled = true;
    try {
      const guardado = this.partId
        ? await Repuestos.actualizar(this.partId, datos)
        : await Repuestos.crear(datos);

      this.notificar(this.partId ? 'Repuesto actualizado.' : 'Repuesto registrado.', 'exito');
      if (typeof this.props.alGuardar === 'function') {
        this.props.alGuardar(guardado);
      } else {
        location.hash = '#/part/' + guardado.id;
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
