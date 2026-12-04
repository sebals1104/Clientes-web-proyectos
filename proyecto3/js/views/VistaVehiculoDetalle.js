// Vista de detalle de vehículo (#64)
//
// Muestra la ficha de un vehículo con sus datos, un resumen de gastos y su
// historial reciente. Permite editar (modal), archivar/reactivar y eliminar
// (ConfirmDialog con el impacto). Recibe { id } del Router.
class VistaVehiculoDetalle {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;
    this.id = Number(props.id);
    this.vehiculo = null;
    this.datos = null;                 // { servicios, cargas, repuestos }
    this.raiz = null;
    this.elementos = {};
    this.componentes = {};
    this.oyentes = [];
    this.destruido = false;
  }

  // Crea la estructura, monta modal, diálogo y avisos, y carga el vehículo.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-vehiculo';
    raiz.setAttribute('aria-labelledby', 'vehiculo-titulo');
    this.raiz = raiz;
    this.contenedor.appendChild(raiz);

    this.componentes.toast = new Toast(this.contenedor, {});
    this.componentes.toast.crear();
    this.configurarModal();
    this.configurarDialogo();
    this.cargar();
    return raiz;
  }

  // Crea el modal de edición con el formulario prellenado.
  configurarModal() {
    const formulario = FormularioVehiculo.crear(null);
    const acciones = document.createElement('div');
    acciones.className = 'formulario__acciones';
    const guardar = document.createElement('button');
    guardar.type = 'submit';
    guardar.className = 'formulario__guardar';
    guardar.textContent = 'Guardar';
    acciones.appendChild(guardar);
    formulario.raiz.appendChild(acciones);

    this.formulario = formulario;
    this.componentes.modal = new Modal(this.contenedor, { titulo: 'Editar vehículo', contenido: formulario.raiz });
    this.componentes.modal.crear();
    formulario.raiz.addEventListener('submit', evento => {
      evento.preventDefault();
      this.guardar();
    });
  }

  // Crea el diálogo de confirmación de eliminación.
  configurarDialogo() {
    this.componentes.dialogo = new ConfirmDialog(this.contenedor, {
      titulo: 'Eliminar vehículo',
      mensaje: 'Esta acción no se puede deshacer.',
      confirmarTexto: 'Eliminar'
    });
    this.componentes.dialogo.crear();
    this.escuchar(this.componentes.dialogo.raiz, 'confirmar', () => this.eliminar());
  }

  // Registra un listener y lo guarda para quitarlo al destruir.
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Carga el vehículo y sus registros, o muestra el error si no existe.
  async cargar() {
    this.raiz.replaceChildren();
    const carga = new LoadingState(this.raiz, { texto: 'Cargando vehículo…' });
    carga.crear();

    try {
      this.vehiculo = await Vehiculos.obtener(this.id);
    } catch (error) {
      if (this.destruido) return;
      this.mostrarNoEncontrado();
      return;
    }
    if (this.destruido) return;
    if (!this.vehiculo) {
      this.mostrarNoEncontrado();
      return;
    }

    const [servicios, cargas, repuestos] = await Promise.all([
      Servicios.listar({ vehicleId: this.id }),
      FuelLogs.listar({ vehicleId: this.id }),
      Repuestos.listar({ vehicleId: this.id })
    ]);
    if (this.destruido) return;
    this.datos = { servicios, cargas, repuestos };
    this.render();
  }

  // Muestra el estado de error con enlace al resumen.
  mostrarNoEncontrado() {
    this.raiz.replaceChildren();
    const error = new ErrorState(this.raiz, { titulo: 'Vehículo no encontrado', mensaje: 'No existe un vehículo con ese identificador.' });
    error.crear();
    const enlace = document.createElement('a');
    enlace.className = 'estado-error__enlace';
    enlace.href = '#/dashboard';
    enlace.textContent = 'Ir al resumen';
    error.raiz.appendChild(enlace);
  }

  // Pinta la ficha, el resumen de gastos y el historial.
  render() {
    const v = this.vehiculo;
    const raiz = this.raiz;
    raiz.replaceChildren();

    const acciones = document.createElement('div');
    acciones.className = 'vehiculo-acciones';
    const volver = document.createElement('a');
    volver.className = 'vehiculo-acciones__volver';
    volver.href = '#/vehicles';
    volver.textContent = '← Volver';
    const editar = document.createElement('button');
    editar.type = 'button';
    editar.className = 'vehiculo-acciones__boton';
    editar.dataset.accion = 'editar';
    editar.textContent = 'Editar';
    const archivar = document.createElement('button');
    archivar.type = 'button';
    archivar.className = 'vehiculo-acciones__boton';
    archivar.dataset.accion = 'archivar';
    archivar.textContent = v.active !== false ? 'Archivar' : 'Reactivar';
    const eliminar = document.createElement('button');
    eliminar.type = 'button';
    eliminar.className = 'vehiculo-acciones__boton vehiculo-acciones__boton--peligro';
    eliminar.dataset.accion = 'eliminar';
    eliminar.textContent = 'Eliminar';
    acciones.append(volver, editar, archivar, eliminar);
    raiz.appendChild(acciones);

    const ficha = document.createElement('article');
    ficha.className = 'ficha-vehiculo';
    ficha.appendChild(this.crearMedia());
    const cuerpo = document.createElement('div');
    cuerpo.className = 'ficha-vehiculo__cuerpo';
    const nombre = document.createElement('h2');
    nombre.id = 'vehiculo-titulo';
    nombre.className = 'ficha-vehiculo__alias';
    nombre.textContent = v.alias;
    const detalle = document.createElement('p');
    detalle.className = 'ficha-vehiculo__detalle';
    detalle.textContent = [v.brand, v.model].filter(Boolean).join(' ') + (v.year ? ' · ' + v.year : '');
    const estado = document.createElement('span');
    estado.className = 'tarjeta-vehiculo__estado tarjeta-vehiculo__estado--' + (v.active !== false ? 'activo' : 'archivado');
    estado.textContent = v.active !== false ? 'Activo' : 'Archivado';
    const datos = document.createElement('dl');
    datos.className = 'ficha-vehiculo__datos';
    this.agregarDato(datos, 'Placa', v.plate || '—');
    this.agregarDato(datos, 'Tipo', Enums.etiquetaDe(Enums.tiposVehiculo, v.type));
    this.agregarDato(datos, 'Combustible', Enums.etiquetaDe(Enums.combustibles, v.fuelType));
    this.agregarDato(datos, 'Odómetro', VehicleCard.formatoOdometro(v.currentOdometer));
    if (v.notes) {
      const notas = document.createElement('p');
      notas.className = 'ficha-vehiculo__notas';
      notas.textContent = v.notes;
      cuerpo.append(nombre, detalle, estado, datos, notas);
    } else {
      cuerpo.append(nombre, detalle, estado, datos);
    }
    ficha.appendChild(cuerpo);
    raiz.appendChild(ficha);

    raiz.appendChild(this.crearTotales());
    raiz.appendChild(this.crearHistorial());

    this.configurarEventos();
  }

  // Crea la media de la ficha (imagen o icono).
  crearMedia() {
    const media = document.createElement('div');
    media.className = 'ficha-vehiculo__media';
    const fuente = this.vehiculo.image;
    if (fuente) {
      const imagen = document.createElement('img');
      imagen.className = 'ficha-vehiculo__imagen';
      imagen.src = fuente;
      imagen.alt = this.vehiculo.alias;
      media.appendChild(imagen);
    } else {
      media.appendChild(VehicleCard.icono());
    }
    return media;
  }

  // Agrega un par término/definición a la lista de datos.
  agregarDato(lista, termino, valor) {
    const dt = document.createElement('dt');
    dt.textContent = termino;
    const dd = document.createElement('dd');
    dd.textContent = valor;
    lista.append(dt, dd);
  }

  // Crea el resumen de gastos del vehículo.
  crearTotales() {
    const porParte = {};
    this.datos.repuestos.forEach(p => { porParte[p.id] = p; });
    const serviciosCompletados = this.datos.servicios.filter(s => s.status === 'completed');
    const gastoServicios = serviciosCompletados.reduce((s, sv) => s + Totales.costoServicio(sv, porParte), 0);
    const gastoCombustible = this.datos.cargas.reduce((s, c) => s + (Number(c.totalCost) || 0), 0);

    const seccion = document.createElement('section');
    seccion.className = 'vehiculo-totales';
    const titulo = document.createElement('h3');
    titulo.textContent = 'Resumen de gastos';
    seccion.appendChild(titulo);
    const lista = document.createElement('div');
    lista.className = 'vehiculo-totales__lista';
    lista.appendChild(this.crearTotal('Gasto en servicios', Dinero.formatear(gastoServicios)));
    lista.appendChild(this.crearTotal('Gasto en combustible', Dinero.formatear(gastoCombustible)));
    lista.appendChild(this.crearTotal('Total', Dinero.formatear(Dinero.redondear(gastoServicios + gastoCombustible)), true));
    seccion.appendChild(lista);
    return seccion;
  }

  // Crea una tarjeta de total.
  crearTotal(etiqueta, valor, destacado) {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'vehiculo-totales__item' + (destacado ? ' vehiculo-totales__item--destacado' : '');
    const nombre = document.createElement('span');
    nombre.textContent = etiqueta;
    const dato = document.createElement('strong');
    dato.textContent = valor;
    tarjeta.append(nombre, dato);
    return tarjeta;
  }

  // Crea el historial reciente (servicios y cargas).
  crearHistorial() {
    const seccion = document.createElement('section');
    seccion.className = 'vehiculo-historial';
    const titulo = document.createElement('h3');
    titulo.textContent = 'Historial reciente';
    seccion.appendChild(titulo);

    const registros = [];
    this.datos.servicios.forEach(s => {
      registros.push({ tipo: 'servicio', fecha: s.date, texto: (s.type === 'repair' ? 'Reparación' : 'Mantenimiento') + (s.status === 'pending' ? ' · Pendiente' : ''), costo: s.status === 'completed' ? s.totalCost : 0 });
    });
    this.datos.cargas.forEach(c => {
      registros.push({ tipo: 'combustible', fecha: c.date, texto: 'Combustible', costo: Number(c.totalCost) || 0 });
    });
    registros.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

    const lista = document.createElement('ul');
    lista.className = 'vehiculo-historial__lista';
    if (registros.length === 0) {
      const vacio = document.createElement('li');
      vacio.className = 'vehiculo-historial__vacio';
      vacio.textContent = 'Todavía no hay registros para este vehículo.';
      lista.appendChild(vacio);
    } else {
      registros.slice(0, 5).forEach(r => {
        const item = document.createElement('li');
        item.className = 'vehiculo-historial__item';
        const texto = document.createElement('span');
        texto.textContent = r.texto + ' · ' + Dinero.formatearFecha(r.fecha);
        const costo = document.createElement('strong');
        costo.textContent = Dinero.formatear(r.costo);
        item.append(texto, costo);
        lista.appendChild(item);
      });
    }
    seccion.appendChild(lista);
    return seccion;
  }

  // Registra Editar, Archivar y Eliminar.
  configurarEventos() {
    this.escuchar(this.raiz, 'click', evento => {
      const boton = evento.target.closest('button[data-accion]');
      if (!boton) return;
      const accion = boton.dataset.accion;
      if (accion === 'editar') this.abrirEditar(boton);
      else if (accion === 'archivar') this.alternarActivo();
      else if (accion === 'eliminar') this.abrirEliminar(boton);
    });
  }

  // Abre el modal de edición con el formulario prellenado.
  abrirEditar(boton) {
    this.formulario.raiz.replaceChildren();
    const nuevo = FormularioVehiculo.crear(this.vehiculo);
    const acciones = document.createElement('div');
    acciones.className = 'formulario__acciones';
    const guardar = document.createElement('button');
    guardar.type = 'submit';
    guardar.className = 'formulario__guardar';
    guardar.textContent = 'Guardar';
    acciones.appendChild(guardar);
    nuevo.raiz.appendChild(acciones);
    this.formulario = nuevo;
    this.componentes.modal.props.contenido = nuevo.raiz;
    this.componentes.modal.cuerpo.replaceChildren(nuevo.raiz);
    nuevo.raiz.addEventListener('submit', evento => {
      evento.preventDefault();
      this.guardar();
    });
    this.componentes.modal.abrir(boton);
  }

  // Archiva o reactiva el vehículo.
  async alternarActivo() {
    try {
      this.vehiculo = await Vehiculos.cambiarActivo(this.id, this.vehiculo.active === false);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo actualizar el vehículo.', 'error');
      return;
    }
    this.componentes.toast.mostrar(this.vehiculo.active !== false ? 'Vehículo reactivado.' : 'Vehículo archivado.', 'exito');
    this.render();
  }

  // Abre el diálogo de eliminación con el impacto concreto.
  abrirEliminar(boton) {
    const impacto = 'Se eliminarán ' + this.datos.servicios.length + (this.datos.servicios.length === 1 ? ' servicio, ' : ' servicios, ') +
      this.datos.repuestos.length + (this.datos.repuestos.length === 1 ? ' repuesto y ' : ' repuestos y ') +
      this.datos.cargas.length + (this.datos.cargas.length === 1 ? ' carga.' : ' cargas.');
    this.componentes.dialogo.detalle.textContent = impacto;
    this.componentes.dialogo.abrir(boton);
  }

  // Elimina el vehículo y vuelve al listado.
  async eliminar() {
    try {
      await Vehiculos.eliminar(this.id);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo eliminar el vehículo.', 'error');
      return;
    }
    this.componentes.toast.mostrar('Vehículo eliminado.', 'exito');
    location.hash = '#/vehicles';
  }

  // Valida y guarda los cambios del vehículo.
  async guardar() {
    if (!FormularioVehiculo.validar(this.formulario.raiz)) return;
    const datos = FormularioVehiculo.leer(this.formulario.raiz);
    try {
      this.vehiculo = await Vehiculos.actualizar(this.id, datos);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo guardar el vehículo.', 'error');
      return;
    }
    this.componentes.modal.cerrar();
    this.componentes.toast.mostrar('Vehículo actualizado.', 'exito');
    this.render();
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
    this.elementos = {};
  }
}
