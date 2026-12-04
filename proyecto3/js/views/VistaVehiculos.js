// Vista de Vehículos (#64)
//
// Lista los vehículos en tarjetas (VehicleCard) con filtros por tipo,
// combustible y estado, y búsqueda por alias, marca, modelo o placa. Permite
// agregar un vehículo con un formulario en modal; al guardar recarga la lista.
class VistaVehiculos {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;
    this.vehiculos = [];
    this.criterios = null;             // últimos criterios del FilterBar
    this.raiz = null;
    this.elementos = {};
    this.componentes = {};
    this.oyentes = [];                 // { elemento, tipo, funcion }
    this.destruido = false;
  }

  // Crea la estructura, monta los componentes y carga los vehículos.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-vehiculos';
    raiz.setAttribute('aria-labelledby', 'vehiculos-titulo');

    const cabecera = document.createElement('div');
    cabecera.className = 'vista-vehiculos__cabecera';
    const titulo = document.createElement('h2');
    titulo.id = 'vehiculos-titulo';
    titulo.textContent = 'Vehículos';
    const agregar = document.createElement('button');
    agregar.type = 'button';
    agregar.className = 'vista-vehiculos__agregar';
    agregar.dataset.accion = 'agregar';
    agregar.textContent = 'Agregar vehículo';
    cabecera.append(titulo, agregar);
    raiz.appendChild(cabecera);

    const filtros = document.createElement('div');
    raiz.appendChild(filtros);

    const lista = document.createElement('div');
    lista.className = 'lista-vehiculos';
    raiz.appendChild(lista);

    const estado = document.createElement('div');
    raiz.appendChild(estado);

    this.raiz = raiz;
    this.elementos = { agregar, filtros, lista, estado };
    this.contenedor.appendChild(raiz);

    this.componentes.filtros = new FilterBar(filtros, {
      textoPlaceholder: 'Buscar por alias, marca, modelo o placa…',
      filtros: [
        { nombre: 'tipo', etiqueta: 'Tipo', todosTexto: 'Todos', opciones: Enums.tiposVehiculo },
        { nombre: 'combustible', etiqueta: 'Combustible', todosTexto: 'Todos', opciones: Enums.combustibles },
        { nombre: 'estado', etiqueta: 'Estado', todosTexto: 'Todos', opciones: [{ valor: 'activo', etiqueta: 'Activos' }, { valor: 'archivado', etiqueta: 'Archivados' }] }
      ]
    });
    this.componentes.filtros.crear();
    this.componentes.toast = new Toast(this.contenedor, {});
    this.componentes.toast.crear();

    this.configurarModal();
    this.configurarEventos();
    this.cargar();
    return raiz;
  }

  // Crea el modal con el formulario de alta de vehículo.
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
    this.componentes.modal = new Modal(this.contenedor, { titulo: 'Agregar vehículo', contenido: formulario.raiz });
    this.componentes.modal.crear();

    formulario.raiz.addEventListener('submit', evento => {
      evento.preventDefault();
      this.guardar();
    });
  }

  // Registra el botón Agregar y el cambio de filtros.
  configurarEventos() {
    this.escuchar(this.elementos.agregar, 'click', () => {
      this.limpiarFormulario();
      this.componentes.modal.abrir(this.elementos.agregar);
    });
    this.escuchar(this.elementos.filtros, 'cambio', evento => {
      this.criterios = evento.detail;
      this.render();
    });
    // La acción de la tarjeta burbujea hasta la lista, que sobrevive al render.
    this.escuchar(this.elementos.lista, 'alternar-activo', evento => this.alternarActivo(evento.detail));
  }

  // Archiva o reactiva el vehículo y refresca la lista.
  async alternarActivo(detalle) {
    const { id, activo } = detalle || {};
    if (!id) return;
    try {
      const actualizado = await Vehiculos.cambiarActivo(id, !activo);
      if (this.destruido) return;
      this.componentes.toast.mostrar(actualizado.active === false ? 'Vehículo archivado.' : 'Vehículo reactivado.', 'exito');
      await this.cargar();
    } catch (error) {
      if (!this.destruido) this.componentes.toast.mostrar(error.message || 'No se pudo cambiar el estado.', 'error');
    }
  }

  // Registra un listener y lo guarda para quitarlo al destruir.
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Vacía el formulario para una nueva alta.
  limpiarFormulario() {
    this.formulario.raiz.reset();
  }

  // Carga los vehículos y pinta la lista.
  async cargar() {
    this.elementos.lista.replaceChildren();
    const carga = new LoadingState(this.elementos.lista, { texto: 'Cargando vehículos…' });
    carga.crear();
    try {
      this.vehiculos = await Vehiculos.listar();
    } catch (error) {
      if (this.destruido) return;
      this.elementos.lista.replaceChildren();
      const estado = new ErrorState(this.elementos.lista, { mensaje: error.message || 'No se pudieron cargar los vehículos.' });
      estado.crear();
      return;
    }
    if (this.destruido) return;
    this.render();
  }

  // Pinta las tarjetas que cumplen los criterios, o el estado vacío.
  render() {
    if (!this.raiz) return;
    const lista = this.elementos.lista;
    lista.replaceChildren();

    const todos = this.vehiculos.length;
    const filtrados = this.vehiculos.filter(v => VistaVehiculos.coincide(v, this.criterios));

    if (todos === 0) {
      const vacio = new EmptyState(lista, { titulo: 'Todavía no hay vehículos', mensaje: 'Agrega tu primer vehículo para empezar a registrar su mantenimiento.', accionTexto: 'Agregar vehículo' });
      vacio.crear();
      lista.addEventListener('accion', () => this.elementos.agregar.click());
      return;
    }
    if (filtrados.length === 0) {
      const vacio = new EmptyState(lista, { titulo: 'Sin resultados', mensaje: 'Ningún vehículo coincide con los filtros.' });
      vacio.crear();
      return;
    }

    filtrados.forEach(vehiculo => {
      const tarjeta = new VehicleCard(lista, { vehiculo });
      tarjeta.crear();
    });
  }

  // Indica si un vehículo cumple los criterios del FilterBar.
  static coincide(vehiculo, criterios) {
    if (!criterios) return true;
    if (criterios.texto) {
      const t = criterios.texto.toLowerCase();
      const en = [vehiculo.alias, vehiculo.brand, vehiculo.model, vehiculo.plate].join(' ').toLowerCase();
      if (!en.includes(t)) return false;
    }
    const s = criterios.selects || {};
    if (s.tipo && vehiculo.type !== s.tipo) return false;
    if (s.combustible && vehiculo.fuelType !== s.combustible) return false;
    if (s.estado) {
      const activo = vehiculo.active !== false;
      if (s.estado === 'activo' && !activo) return false;
      if (s.estado === 'archivado' && activo) return false;
    }
    return true;
  }

  // Valida y guarda el vehículo nuevo.
  async guardar() {
    if (!FormularioVehiculo.validar(this.formulario.raiz)) return;
    const datos = FormularioVehiculo.leer(this.formulario.raiz);
    try {
      await Vehiculos.crear(datos);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo guardar el vehículo.', 'error');
      return;
    }
    this.componentes.modal.cerrar();
    this.componentes.toast.mostrar('Vehículo agregado.', 'exito');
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
    this.elementos = {};
  }
}
