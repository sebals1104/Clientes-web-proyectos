// Vista de detalle de servicio (#65)
//
// Muestra el servicio completo (datos, tareas y repuestos usados) con su costo
// total. Permite editar (modal), cambiar el estado pendiente/completado,
// eliminar con confirmación y agregar o quitar repuestos del inventario.
// Recibe { id } del Router.
class VistaServicioDetalle {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;
    this.id = Number(props.id);
    this.servicio = null;
    this.vehiculo = null;
    this.inventario = [];
    this.partesUsadas = [];            // snapshots de partsUsed
    this.vehiculosActivos = [];
    this.raiz = null;
    this.componentes = {};
    this.oyentes = [];
    this.destruido = false;
  }

  // Crea la estructura, monta modales, diálogo y avisos, y carga el servicio.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-servicio';
    raiz.setAttribute('aria-labelledby', 'servicio-titulo');
    this.raiz = raiz;
    this.contenedor.appendChild(raiz);

    this.componentes.toast = new Toast(this.contenedor, {});
    this.componentes.toast.crear();
    this.configurarModalEditar();
    this.configurarModalAgregar();
    this.configurarDialogo();
    this.cargar();
    return raiz;
  }

  // Crea el modal de edición (se llena al abrir).
  configurarModalEditar() {
    this.componentes.modalEditar = new Modal(this.contenedor, { titulo: 'Editar servicio' });
    this.componentes.modalEditar.crear();
  }

  // Crea el modal para agregar un repuesto del inventario al servicio.
  configurarModalAgregar() {
    const form = this.crearFormularioAgregar();
    this.componentes.modalAgregar = new Modal(this.contenedor, { titulo: 'Agregar repuesto del inventario', contenido: form });
    this.componentes.modalAgregar.crear();
    form.addEventListener('submit', evento => {
      evento.preventDefault();
      this.guardarRepuesto();
    });
  }

  // Crea el diálogo de confirmación de eliminación.
  configurarDialogo() {
    this.componentes.dialogo = new ConfirmDialog(this.contenedor, {
      titulo: 'Eliminar servicio',
      mensaje: 'Esta acción no se puede deshacer. Los repuestos usados volverán al inventario.',
      confirmarTexto: 'Eliminar'
    });
    this.componentes.dialogo.crear();
    this.escuchar(this.componentes.dialogo.raiz, 'confirmar', () => this.eliminar());
  }

  // Construye el formulario de agregar repuesto: selector y cantidad.
  crearFormularioAgregar() {
    const form = document.createElement('form');
    form.className = 'formulario';
    form.noValidate = true;

    const campoParte = document.createElement('div');
    campoParte.className = 'formulario__campo';
    const labelParte = document.createElement('label');
    labelParte.textContent = 'Repuesto';
    const select = document.createElement('select');
    select.name = 'partId';
    select.className = 'formulario__control';
    const vacia = document.createElement('option');
    vacia.value = '';
    vacia.textContent = 'Elige un repuesto…';
    select.appendChild(vacia);
    this.inventario.forEach(parte => {
      const stock = Number(parte.stock) || 0;
      if (stock <= 0) return;
      const op = document.createElement('option');
      op.value = String(parte.id);
      op.textContent = parte.name + ' — ' + stock + ' en stock — ' + Dinero.formatear(parte.unitCost);
      select.appendChild(op);
    });
    labelParte.appendChild(select);
    campoParte.appendChild(labelParte);

    const campoCantidad = document.createElement('div');
    campoCantidad.className = 'formulario__campo';
    const labelCantidad = document.createElement('label');
    labelCantidad.textContent = 'Cantidad';
    const cantidad = document.createElement('input');
    cantidad.type = 'number';
    cantidad.name = 'quantity';
    cantidad.className = 'formulario__control';
    cantidad.min = '1';
    cantidad.step = '1';
    cantidad.value = '1';
    labelCantidad.appendChild(cantidad);
    campoCantidad.appendChild(labelCantidad);

    const guardar = document.createElement('button');
    guardar.type = 'submit';
    guardar.className = 'formulario__guardar';
    guardar.textContent = 'Agregar';

    form.append(campoParte, campoCantidad, guardar);

    // Ajusta el máximo de cantidad al stock del repuesto elegido.
    select.addEventListener('change', () => {
      const parte = this.inventario.find(p => Number(p.id) === Number(select.value));
      cantidad.max = parte ? String(Number(parte.stock) || 0) : '';
      if (parte) cantidad.value = '1';
    });

    return form;
  }

  // Registra un listener y lo guarda para quitarlo al destruir.
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Carga el servicio, su vehículo y el inventario, o muestra el error.
  async cargar() {
    this.raiz.replaceChildren();
    const carga = new LoadingState(this.raiz, { texto: 'Cargando servicio…' });
    carga.crear();

    try {
      this.servicio = await Servicios.obtener(this.id);
    } catch (error) {
      if (this.destruido) return;
      this.mostrarNoEncontrado();
      return;
    }
    if (this.destruido) return;
    if (!this.servicio) {
      this.mostrarNoEncontrado();
      return;
    }

    const [vehiculo, inventario, vehiculos] = await Promise.all([
      Vehiculos.obtener(this.servicio.vehicleId),
      Repuestos.listar(),
      Vehiculos.listar()
    ]);
    if (this.destruido) return;
    this.vehiculo = vehiculo || { alias: 'Vehículo' };
    this.vehiculosActivos = vehiculos.filter(v => v.active !== false);
    this.inventario = inventario;
    this.partesUsadas = this.servicio.partsUsed || [];
    this.render();
  }

  // Muestra el error con enlace al resumen.
  mostrarNoEncontrado() {
    this.raiz.replaceChildren();
    const error = new ErrorState(this.raiz, { titulo: 'Servicio no encontrado', mensaje: 'No existe un servicio con ese identificador.' });
    error.crear();
    const enlace = document.createElement('a');
    enlace.className = 'estado-error__enlace';
    enlace.href = '#/dashboard';
    enlace.textContent = 'Ir al resumen';
    error.raiz.appendChild(enlace);
  }

  // Pinta la ficha, las tareas y los repuestos usados.
  render() {
    const s = this.servicio;
    const raiz = this.raiz;
    raiz.replaceChildren();

    const acciones = document.createElement('div');
    acciones.className = 'vehiculo-acciones';
    const volver = document.createElement('a');
    volver.className = 'vehiculo-acciones__volver';
    volver.href = '#/services';
    volver.textContent = '← Volver';
    const editar = this.crearBoton('editar', 'Editar');
    const estado = this.crearBoton('estado', s.status === 'pending' ? 'Marcar como completado' : 'Marcar como pendiente');
    const eliminar = this.crearBoton('eliminar', 'Eliminar', true);
    acciones.append(volver, editar, estado, eliminar);
    raiz.appendChild(acciones);

    const ficha = document.createElement('article');
    ficha.className = 'ficha-servicio';
    const titulo = document.createElement('h2');
    titulo.id = 'servicio-titulo';
    titulo.className = 'ficha-servicio__titulo';
    titulo.textContent = (s.type === 'repair' ? 'Reparación' : 'Mantenimiento') + (s.category ? ' · ' + Enums.etiquetaDe(Enums.categoriasServicio, s.category) : '');
    const datos = document.createElement('dl');
    datos.className = 'ficha-servicio__datos';
    this.dato(datos, 'Vehículo', this.vehiculo.alias);
    this.dato(datos, 'Fecha', Dinero.formatearFecha(s.date));
    this.dato(datos, 'Odómetro', VehicleCard.formatoOdometro(s.odometer));
    this.dato(datos, 'Taller', s.workshop || '—');
    this.dato(datos, 'Mano de obra', Dinero.formatear(s.laborCost));
    this.dato(datos, 'Estado', s.status === 'pending' ? 'Pendiente' : 'Completado');
    this.dato(datos, 'Total', Dinero.formatear(s.totalCost));
    ficha.append(titulo, datos);
    if (s.description) {
      const descripcion = document.createElement('p');
      descripcion.className = 'ficha-servicio__descripcion';
      descripcion.textContent = s.description;
      ficha.appendChild(descripcion);
    }
    if (s.notes) {
      const notas = document.createElement('p');
      notas.className = 'ficha-servicio__notas';
      notas.textContent = s.notes;
      ficha.appendChild(notas);
    }
    raiz.appendChild(ficha);

    raiz.appendChild(this.crearTareas());
    raiz.appendChild(this.crearRepuestos());

    this.configurarEventos();
  }

  // Crea un botón de acción.
  crearBoton(accion, texto, peligro) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'vehiculo-acciones__boton' + (peligro ? ' vehiculo-acciones__boton--peligro' : '');
    boton.dataset.accion = accion;
    boton.textContent = texto;
    return boton;
  }

  // Agrega un par término/definición.
  dato(lista, termino, valor) {
    const dt = document.createElement('dt');
    dt.textContent = termino;
    const dd = document.createElement('dd');
    dd.textContent = valor;
    lista.append(dt, dd);
  }

  // Crea la sección de tareas.
  crearTareas() {
    const seccion = document.createElement('section');
    seccion.className = 'servicio-tareas';
    const titulo = document.createElement('h3');
    titulo.textContent = 'Tareas realizadas';
    seccion.appendChild(titulo);
    const lista = document.createElement('ul');
    lista.className = 'servicio-tareas__lista';
    if ((this.servicio.tasks || []).length === 0) {
      const vacio = document.createElement('li');
      vacio.className = 'servicio-tareas__vacio';
      vacio.textContent = 'Sin tareas registradas.';
      lista.appendChild(vacio);
    } else {
      this.servicio.tasks.forEach(t => {
        const item = document.createElement('li');
        item.className = 'servicio-tareas__item';
        const nombre = document.createElement('span');
        nombre.textContent = t.name;
        const costo = document.createElement('strong');
        costo.textContent = Dinero.formatear(t.cost);
        item.append(nombre, costo);
        if (t.notes) {
          const notas = document.createElement('small');
          notas.textContent = t.notes;
          item.appendChild(notas);
        }
        lista.appendChild(item);
      });
    }
    seccion.appendChild(lista);
    return seccion;
  }

  // Crea la sección de repuestos usados con su acción de agregar.
  crearRepuestos() {
    const seccion = document.createElement('section');
    seccion.className = 'servicio-repuestos';
    const cabecera = document.createElement('div');
    cabecera.className = 'servicio-repuestos__cabecera';
    const titulo = document.createElement('h3');
    titulo.textContent = 'Repuestos usados';
    const agregar = document.createElement('button');
    agregar.type = 'button';
    agregar.className = 'vista-servicios__nuevo';
    agregar.dataset.accion = 'agregar-repuesto';
    agregar.textContent = 'Agregar del inventario';
    cabecera.append(titulo, agregar);
    seccion.appendChild(cabecera);

    const lista = document.createElement('ul');
    lista.className = 'servicio-repuestos__lista';
    if (this.partesUsadas.length === 0) {
      const vacio = document.createElement('li');
      vacio.className = 'servicio-repuestos__vacio';
      vacio.textContent = 'Este servicio no usó repuestos.';
      lista.appendChild(vacio);
    } else {
      this.partesUsadas.forEach(uso => {
        const item = document.createElement('li');
        item.className = 'servicio-repuestos__item';

        const existe = this.inventario.some(p => Number(p.id) === Number(uso.partId));
        let nombre;
        if (existe) {
          nombre = document.createElement('a');
          nombre.href = '#/part/' + uso.partId;
        } else {
          nombre = document.createElement('span');
        }
        nombre.textContent = uso.name + ' ×' + uso.quantity;

        const costo = document.createElement('strong');
        costo.textContent = Dinero.formatear(uso.totalCost);

        const quitar = document.createElement('button');
        quitar.type = 'button';
        quitar.className = 'servicio-repuestos__quitar';
        quitar.dataset.accion = 'quitar-repuesto';
        quitar.dataset.partId = String(uso.partId);
        quitar.textContent = 'Quitar';

        item.append(nombre, costo, quitar);
        lista.appendChild(item);
      });
    }
    seccion.appendChild(lista);
    return seccion;
  }

  // Registra Editar, estado, eliminar, agregar y quitar repuesto.
  configurarEventos() {
    this.escuchar(this.raiz, 'click', evento => {
      const boton = evento.target.closest('button[data-accion]');
      if (!boton) return;
      const accion = boton.dataset.accion;
      if (accion === 'editar') this.abrirEditar(boton);
      else if (accion === 'estado') this.alternarEstado();
      else if (accion === 'eliminar') this.componentes.dialogo.abrir(boton);
      else if (accion === 'agregar-repuesto') this.abrirAgregar(boton);
      else if (accion === 'quitar-repuesto') this.quitarRepuesto(Number(boton.dataset.partId));
    });
  }

  // Abre el modal para agregar un repuesto del inventario.
  abrirAgregar(boton) {
    const conStock = this.inventario.filter(p => (Number(p.stock) || 0) > 0);
    if (conStock.length === 0) {
      this.componentes.toast.mostrar('No hay repuestos con stock en el inventario.', 'error');
      return;
    }
    this.componentes.modalAgregar.abrir(boton);
  }

  // Abre el modal de edición con el formulario prellenado.
  abrirEditar(boton) {
    const form = FormularioServicio.crear(this.servicio, this.vehiculosActivos, this.inventario);
    const guardar = document.createElement('button');
    guardar.type = 'submit';
    guardar.className = 'formulario__guardar';
    guardar.textContent = 'Guardar';
    form.raiz.appendChild(guardar);
    form.raiz.addEventListener('submit', evento => {
      evento.preventDefault();
      this.guardarEdicion(form);
    });
    this.componentes.modalEditar.cuerpo.replaceChildren(form.raiz);
    this.componentes.modalEditar.abrir(boton);
  }

  // Valida y guarda los cambios del servicio.
  async guardarEdicion(form) {
    if (!FormularioServicio.validar(form.raiz)) return;
    const datos = FormularioServicio.leer(form.raiz);
    try {
      this.servicio = await Servicios.actualizar(this.id, datos);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo guardar el servicio.', 'error');
      return;
    }
    this.componentes.modalEditar.cerrar();
    this.componentes.toast.mostrar('Servicio actualizado.', 'exito');
    this.cargar();
  }

  // Alterna entre pendiente y completado.
  async alternarEstado() {
    try {
      this.servicio = await Servicios.cambiarEstado(this.id, this.servicio.status === 'pending' ? 'completed' : 'pending');
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo cambiar el estado.', 'error');
      return;
    }
    this.componentes.toast.mostrar(this.servicio.status === 'pending' ? 'Marcado como pendiente.' : 'Marcado como completado.', 'exito');
    this.render();
  }

  // Elimina el servicio y vuelve al listado.
  async eliminar() {
    try {
      await Servicios.eliminar(this.id);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo eliminar el servicio.', 'error');
      return;
    }
    this.componentes.toast.mostrar('Servicio eliminado.', 'exito');
    location.hash = '#/services';
  }

  // Agrega unidades de un repuesto del inventario al servicio.
  async guardarRepuesto() {
    const form = this.componentes.modalAgregar.cuerpo.querySelector('form');
    const partId = Number(form.elements['partId'].value);
    const cantidad = Math.max(1, Math.floor(Number(form.elements['quantity'].value) || 1));
    if (!partId) {
      this.componentes.toast.mostrar('Elige un repuesto del inventario.', 'error');
      return;
    }
    try {
      await Servicios.agregarRepuesto(this.id, partId, cantidad);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo agregar el repuesto.', 'error');
      return;
    }
    this.componentes.modalAgregar.cerrar();
    this.componentes.toast.mostrar('Repuesto agregado.', 'exito');
    this.cargar();
  }

  // Quita un repuesto del servicio y repone su stock.
  async quitarRepuesto(partId) {
    try {
      await Servicios.quitarRepuesto(this.id, partId);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo quitar el repuesto.', 'error');
      return;
    }
    this.componentes.toast.mostrar('Repuesto quitado y devuelto al inventario.', 'exito');
    this.cargar();
  }

  // Libera los componentes, los listeners y saca su elemento del DOM.
  destruir() {
    this.destruido = true;
    Object.values(this.componentes).forEach(c => c.destruir());
    this.componentes = {};
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
