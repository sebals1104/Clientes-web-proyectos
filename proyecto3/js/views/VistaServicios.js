// Vista de Servicios (#65)
//
// Lista los servicios con filtros por vehículo, tipo, categoría, estado, rango
// de fechas y texto. Cada fila enlaza al detalle. Permite ir al alta.
class VistaServicios {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;
    this.servicios = [];
    this.vehiculos = [];
    this.criterios = null;
    this.raiz = null;
    this.elementos = {};
    this.componentes = {};
    this.oyentes = [];
    this.destruido = false;
  }

  // Crea la estructura, monta los componentes y carga los datos.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-servicios';
    raiz.setAttribute('aria-labelledby', 'servicios-titulo');

    const cabecera = document.createElement('div');
    cabecera.className = 'vista-servicios__cabecera';
    const titulo = document.createElement('h2');
    titulo.id = 'servicios-titulo';
    titulo.textContent = 'Servicios';
    const nuevo = document.createElement('a');
    nuevo.className = 'vista-servicios__nuevo';
    nuevo.href = '#/service/new';
    nuevo.textContent = 'Nuevo servicio';
    cabecera.append(titulo, nuevo);
    raiz.appendChild(cabecera);

    const filtros = document.createElement('div');
    raiz.appendChild(filtros);
    const lista = document.createElement('div');
    lista.className = 'lista-servicios';
    raiz.appendChild(lista);

    this.raiz = raiz;
    this.elementos = { filtros, lista };
    this.contenedor.appendChild(raiz);

    const categorias = Enums.categoriasServicio.filter(c => c.valor !== 'maintenance' && c.valor !== 'repair');
    this.componentes.filtros = new FilterBar(filtros, {
      textoPlaceholder: 'Buscar por descripción, taller o notas…',
      filtros: [
        { nombre: 'vehicleId', etiqueta: 'Vehículo', todosTexto: 'Todos', opciones: [] },
        { nombre: 'type', etiqueta: 'Tipo', todosTexto: 'Todos', opciones: [{ valor: 'maintenance', etiqueta: 'Mantenimiento' }, { valor: 'repair', etiqueta: 'Reparación' }] },
        { nombre: 'category', etiqueta: 'Categoría', todosTexto: 'Todas', opciones: categorias },
        { nombre: 'status', etiqueta: 'Estado', todosTexto: 'Todos', opciones: [{ valor: 'completed', etiqueta: 'Completados' }, { valor: 'pending', etiqueta: 'Pendientes' }] }
      ]
    });
    this.componentes.filtros.crear();
    this.componentes.toast = new Toast(this.contenedor, {});
    this.componentes.toast.crear();

    this.configurarEventos();
    this.cargar();
    return raiz;
  }

  // Registra el cambio de filtros.
  configurarEventos() {
    this.escuchar(this.elementos.filtros, 'cambio', evento => {
      this.criterios = evento.detail;
      this.render();
    });
  }

  // Registra un listener y lo guarda para quitarlo al destruir.
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Carga vehículos y servicios, y pinta la lista.
  async cargar() {
    this.elementos.lista.replaceChildren();
    const carga = new LoadingState(this.elementos.lista, { texto: 'Cargando servicios…' });
    carga.crear();
    try {
      const [vehiculos, servicios] = await Promise.all([Vehiculos.listar(), Servicios.listar()]);
      this.vehiculos = vehiculos;
      this.servicios = servicios;
    } catch (error) {
      if (this.destruido) return;
      this.elementos.lista.replaceChildren();
      const estado = new ErrorState(this.elementos.lista, { mensaje: error.message || 'No se pudieron cargar los servicios.' });
      estado.crear();
      return;
    }
    if (this.destruido) return;
    this.pintarVehiculos();
    this.render();
  }

  // Llena el selector de vehículo del filtro.
  pintarVehiculos() {
    const select = this.componentes.filtros.selects.vehicleId;
    if (!select) return;
    while (select.firstChild) select.removeChild(select.firstChild);
    const todos = document.createElement('option');
    todos.value = '';
    todos.textContent = 'Todos';
    select.appendChild(todos);
    this.vehiculos.forEach(v => {
      const opcion = document.createElement('option');
      opcion.value = String(v.id);
      opcion.textContent = v.alias;
      select.appendChild(opcion);
    });
  }

  // Pinta las filas que cumplen los criterios, o el estado vacío.
  render() {
    if (!this.raiz) return;
    const lista = this.elementos.lista;
    lista.replaceChildren();

    if (this.servicios.length === 0) {
      const vacio = new EmptyState(lista, { titulo: 'Todavía no hay servicios', mensaje: 'Registra el primer mantenimiento o reparación de tus vehículos.', accionTexto: 'Nuevo servicio' });
      vacio.crear();
      lista.addEventListener('accion', () => { location.hash = '#/service/new'; });
      return;
    }

    const filtrados = this.servicios.filter(s => VistaServicios.coincide(s, this.criterios));
    if (filtrados.length === 0) {
      const vacio = new EmptyState(lista, { titulo: 'Sin resultados', mensaje: 'Ningún servicio coincide con los filtros.' });
      vacio.crear();
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'lista-servicios__lista';
    filtrados.forEach(servicio => ul.appendChild(VistaServicios.crearFila(servicio)));
    lista.appendChild(ul);
  }

  // Crea una fila de servicio que enlaza al detalle.
  static crearFila(servicio) {
    const item = document.createElement('li');
    item.className = 'servicio-fila';
    const enlace = document.createElement('a');
    enlace.className = 'servicio-fila__enlace';
    enlace.href = '#/service/' + servicio.id;

    const tipo = document.createElement('span');
    tipo.className = 'servicio-fila__tipo servicio-fila__tipo--' + servicio.type;
    tipo.textContent = servicio.type === 'repair' ? 'Reparación' : 'Mantenimiento';

    const principal = document.createElement('span');
    principal.className = 'servicio-fila__principal';
    principal.textContent = (servicio.category ? Enums.etiquetaDe(Enums.categoriasServicio, servicio.category) + ' · ' : '') + Dinero.formatearFecha(servicio.date);

    const costo = document.createElement('strong');
    costo.className = 'servicio-fila__costo';
    costo.textContent = Dinero.formatear(servicio.totalCost);

    if (servicio.status === 'pending') {
      const pendiente = document.createElement('span');
      pendiente.className = 'servicio-fila__pendiente';
      pendiente.textContent = 'Pendiente';
      enlace.append(tipo, principal, pendiente, costo);
    } else {
      enlace.append(tipo, principal, costo);
    }

    item.appendChild(enlace);
    return item;
  }

  // Indica si un servicio cumple los criterios del FilterBar.
  static coincide(servicio, criterios) {
    if (!criterios) return true;
    if (criterios.texto) {
      const t = criterios.texto.toLowerCase();
      const en = [servicio.description, servicio.workshop, servicio.notes].join(' ').toLowerCase();
      if (!en.includes(t)) return false;
    }
    if (criterios.desde && servicio.date < criterios.desde) return false;
    if (criterios.hasta && servicio.date > criterios.hasta) return false;
    const s = criterios.selects || {};
    if (s.vehicleId && Number(servicio.vehicleId) !== Number(s.vehicleId)) return false;
    if (s.type && servicio.type !== s.type) return false;
    if (s.category && servicio.category !== s.category) return false;
    if (s.status && servicio.status !== s.status) return false;
    return true;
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
