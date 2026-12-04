// Vista de inventario de repuestos (#66)
//
// Lista los repuestos del inventario con filtros por texto, categoría,
// proveedor y estado de stock. Muestra stock, valor y bajo stock, y permite
// registrar, editar, ver el detalle y eliminar repuestos. Un repuesto es
// global: no se asocia a vehículos ni a servicios desde aquí.
class VistaParts {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props; // { toast }
    this.estado = {
      texto: '',
      category: '',
      supplier: '',
      stockEstado: ''
    };
    this.raiz = null;
    this.elementos = {};
    this.filtroBar = null;
    this.repuestos = [];
    this.oyentes = [];
    this.modales = [];
    this.toastLocal = null;
    this.token = 0;
    this.destruido = false;
  }

  // Abre el modal para reponer stock de un repuesto.
  // `opciones.alTerminar(repuesto)` se llama tras guardar; los errores se
  // muestran dentro del modal.
  static abrirModalReponer(repuesto, opciones = {}) {
    const contenido = document.createElement('div');
    contenido.className = 'modal-asociar';

    const info = document.createElement('p');
    info.className = 'registro-item__meta';
    info.textContent = 'Stock actual: ' + (Number(repuesto.stock) || 0) + ' · Costo unitario: ' + Dinero.formatear(repuesto.unitCost);
    contenido.appendChild(info);

    const campoCantidad = document.createElement('div');
    campoCantidad.className = 'formulario__campo';
    const labelCantidad = document.createElement('label');
    labelCantidad.textContent = 'Unidades a reponer';
    const cantidad = document.createElement('input');
    cantidad.type = 'number';
    cantidad.className = 'formulario__control';
    cantidad.min = '1';
    cantidad.step = '1';
    cantidad.value = '1';
    labelCantidad.appendChild(cantidad);
    campoCantidad.appendChild(labelCantidad);

    const campoCosto = document.createElement('div');
    campoCosto.className = 'formulario__campo';
    const labelCosto = document.createElement('label');
    labelCosto.textContent = 'Nuevo costo unitario (opcional)';
    const costo = document.createElement('input');
    costo.type = 'number';
    costo.className = 'formulario__control';
    costo.min = '0';
    costo.step = '0.01';
    costo.value = String(Number(repuesto.unitCost) || 0);
    labelCosto.appendChild(costo);
    campoCosto.appendChild(labelCosto);

    const error = document.createElement('p');
    error.className = 'formulario__error';
    error.hidden = true;

    const acciones = document.createElement('div');
    acciones.className = 'modal__acciones';
    const confirmar = document.createElement('button');
    confirmar.type = 'button';
    confirmar.className = 'boton boton--primario';
    confirmar.textContent = 'Reponer stock';
    acciones.appendChild(confirmar);

    contenido.append(campoCantidad, campoCosto, error, acciones);

    const modal = new Modal(document.body, { titulo: 'Reponer «' + repuesto.name + '»', contenido });
    modal.crear();

    const guardar = async () => {
      const unidades = Math.floor(Number(cantidad.value) || 0);
      const nuevoCosto = costo.value.trim() === '' ? null : Number(costo.value);
      error.hidden = true;
      if (unidades < 1) { error.textContent = 'La cantidad debe ser al menos 1.'; error.hidden = false; return; }
      if (nuevoCosto != null && (!Number.isFinite(nuevoCosto) || nuevoCosto < 0)) {
        error.textContent = 'El costo unitario no puede ser negativo.'; error.hidden = false; return;
      }
      confirmar.disabled = true;
      try {
        const actualizado = await Repuestos.reponer(repuesto.id, { quantity: unidades, unitCost: nuevoCosto });
        modal.cerrar();
        if (typeof opciones.alTerminar === 'function') opciones.alTerminar(actualizado);
      } catch (e) {
        error.textContent = e && e.message ? e.message : 'No se pudo reponer el stock.';
        error.hidden = false;
      } finally {
        confirmar.disabled = false;
      }
    };

    confirmar.addEventListener('click', guardar);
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
    titulo.textContent = 'Inventario de repuestos';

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

  // Carga los repuestos del inventario desde IndexedDB.
  async cargar() {
    const token = ++this.token;
    Dom.limpiar(this.elementos.contenido);
    const carga = typeof LoadingState === 'function'
      ? new LoadingState(this.elementos.contenido, { texto: 'Cargando repuestos…' })
      : null;
    if (carga) carga.crear();

    try {
      const repuestos = await Repuestos.listar();
      if (this.destruido || token !== this.token) return;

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
          nombre: 'stockEstado',
          etiqueta: 'Stock',
          todosTexto: 'Todos',
          valor: this.estado.stockEstado,
          opciones: [
            { valor: 'con', etiqueta: 'Con stock' },
            { valor: 'bajo', etiqueta: 'Bajo stock' },
            { valor: 'sin', etiqueta: 'Sin stock' }
          ]
        }
      ]
    });
    const barra = this.filtroBar.crear();
    if (this.estado.texto && this.filtroBar.elementos.texto) {
      this.filtroBar.elementos.texto.value = this.estado.texto;
    }

    this.escuchar(barra, 'cambio', evento => {
      const d = evento.detail || {};
      const sel = d.selects || {};
      this.estado.texto = d.texto || '';
      this.estado.category = sel.category || '';
      this.estado.supplier = sel.supplier || '';
      this.estado.stockEstado = sel.stockEstado || '';
      this.render();
    });
  }

  // Filtra los repuestos según el estado actual.
  filtrados() {
    return this.repuestos.filter(r => Repuestos.coincide(r, this.estado));
  }

  // Indica si un repuesto está bajo su stock mínimo.
  static esBajoStock(repuesto) {
    const stock = Number(repuesto.stock) || 0;
    const minimo = Number(repuesto.minStock) || 0;
    return stock > 0 && minimo > 0 && stock <= minimo;
  }

  // Pinta los indicadores y la lista de repuestos.
  render() {
    const lista = this.filtrados();

    this.pintarResumen(lista);

    const cont = this.elementos.contenido;
    Dom.limpiar(cont);

    if (this.repuestos.length === 0) {
      if (typeof EmptyState === 'function') {
        const vacio = new EmptyState(cont, {
          titulo: 'Inventario vacío',
          mensaje: 'Registra tu primer repuesto para controlar su stock y costo.',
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

    const seccion = document.createElement('section');
    seccion.className = 'repuestos-seccion';

    const cabecera = document.createElement('div');
    cabecera.className = 'repuestos-seccion__cabecera';
    const titulo = document.createElement('h3');
    titulo.className = 'repuestos-seccion__titulo';
    titulo.textContent = 'Repuestos (' + lista.length + ')';
    const total = document.createElement('strong');
    total.className = 'repuestos-seccion__total';
    total.textContent = 'Valor: ' + Dinero.formatear(Dinero.sumar(lista.map(r => Repuestos.valorDe(r))));
    cabecera.append(titulo, total);
    seccion.appendChild(cabecera);

    const ul = document.createElement('ul');
    ul.className = 'lista-registros';
    lista.forEach(item => ul.appendChild(this.crearFilaRepuesto(item)));
    seccion.appendChild(ul);
    cont.appendChild(seccion);
  }

  // Pinta las tarjetas resumen superiores.
  pintarResumen(lista) {
    const cont = this.elementos.resumen;
    Dom.limpiar(cont);

    const sinStock = lista.filter(r => (Number(r.stock) || 0) <= 0).length;
    const bajoStock = lista.filter(r => VistaParts.esBajoStock(r)).length;
    const valor = Dinero.sumar(lista.map(r => Repuestos.valorDe(r)));

    cont.append(
      this.crearIndicador('Repuestos mostrados', String(lista.length)),
      this.crearIndicador('Sin stock (' + sinStock + ')', String(sinStock), sinStock > 0 ? 'informativo' : ''),
      this.crearIndicador('Bajo stock (' + bajoStock + ')', String(bajoStock), bajoStock > 0 ? 'informativo' : ''),
      this.crearIndicador('Valor del inventario', Dinero.formatear(valor), 'destacado')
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

  // Crea una fila de repuesto con stock, valor y acciones.
  crearFilaRepuesto(r) {
    const stock = Number(r.stock) || 0;
    const bajo = VistaParts.esBajoStock(r);
    const li = document.createElement('li');
    li.className = 'registro-item' + (stock <= 0 ? ' registro-item--pendiente' : '');

    const info = document.createElement('div');
    info.className = 'registro-item__cuerpo';

    const tituloFila = document.createElement('div');
    tituloFila.className = 'registro-item__titulo-fila';

    const enlace = document.createElement('a');
    enlace.className = 'registro-item__titulo';
    enlace.href = '#/repuestos/' + r.id;
    enlace.textContent = r.name;

    const insignia = document.createElement('span');
    let clase = 'estado-insignia--exito';
    let texto = stock + ' en stock';
    if (stock <= 0) { clase = 'estado-insignia--peligro'; texto = 'Sin stock'; }
    else if (bajo) { clase = 'estado-insignia--aviso'; texto = stock + ' en stock · bajo'; }
    insignia.className = 'estado-insignia ' + clase;
    insignia.textContent = texto;

    tituloFila.append(enlace, insignia);

    const meta = document.createElement('p');
    meta.className = 'registro-item__meta';
    const partes = [];
    if (r.category) partes.push(Enums.etiquetaDe(Enums.categoriasRepuesto, r.category));
    if (r.brand) partes.push(r.brand);
    if (r.partNumber) partes.push('N° ' + r.partNumber);
    if (r.supplier) partes.push(r.supplier);
    meta.textContent = partes.join(' · ') || 'Sin datos adicionales';

    info.append(tituloFila, meta);

    const importe = document.createElement('div');
    importe.className = 'registro-item__importe';
    const valor = document.createElement('strong');
    valor.className = 'registro-item__costo';
    valor.textContent = Dinero.formatear(Repuestos.valorDe(r));
    const detalleCant = document.createElement('span');
    detalleCant.className = 'registro-item__sub';
    detalleCant.textContent = stock + ' × ' + Dinero.formatear(r.unitCost);
    importe.append(valor, detalleCant);

    const acciones = document.createElement('div');
    acciones.className = 'registro-item__acciones';

    const btnReponer = document.createElement('button');
    btnReponer.type = 'button';
    btnReponer.className = 'boton boton--pequeno boton--primario';
    btnReponer.textContent = 'Reponer stock';
    this.escuchar(btnReponer, 'click', () => {
      const modal = VistaParts.abrirModalReponer(r, {
        disparador: btnReponer,
        alTerminar: (actualizado) => {
          this.notificar('Stock actualizado: ' + actualizado.stock + ' unidades.', 'exito');
          this.cargar();
        }
      });
      this.modales.push(modal);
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

    acciones.append(btnReponer, btnEditar, btnEliminar);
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

  // Pide confirmación antes de eliminar un repuesto.
  confirmarEliminar(repuesto, disparador) {
    const dialogo = new ConfirmDialog(document.body, {
      titulo: 'Eliminar repuesto',
      mensaje: '¿Seguro que deseas eliminar «' + repuesto.name + '» del inventario?',
      detalle: 'Los servicios que ya lo usaron conservan su costo registrado.',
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
