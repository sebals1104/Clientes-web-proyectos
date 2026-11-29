// Vista de Resumen (dashboard) (#69)
//
// Página principal con indicadores, cinco gráficos (Chart.js) y los últimos
// registros. Tiene filtros de período (mes por defecto, trimestre, año o rango)
// y de vehículo (uno o todos). Los totales se recalculan al abrir la vista y al
// cambiar los filtros; los gráficos se destruyen al salir. Las configuraciones
// de los gráficos viven en graficosResumen.js.
class VistaResumen {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;                    // { signal, estado }
    this.estado = {
      periodo: 'mes',
      desde: null,
      hasta: null,
      vehicleId: null                      // null = todos los vehículos
    };
    this.datos = null;                     // datos crudos cargados
    this.token = 0;                        // descarta cargas obsoletas
    this.raiz = null;
    this.elementos = {};
    this.componentes = {};                 // ChartCards por gráfico
    this.oyentes = [];                     // { elemento, tipo, funcion }
    this.destruido = false;
  }

  // Crea la estructura, monta los gráficos y carga o restaura el estado.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-resumen';
    raiz.setAttribute('aria-labelledby', 'resumen-titulo');

    const titulo = document.createElement('h2');
    titulo.id = 'resumen-titulo';
    titulo.textContent = 'Resumen';
    raiz.appendChild(titulo);

    const filtros = document.createElement('div');
    filtros.className = 'resumen-filtros';

    const periodo = document.createElement('select');
    periodo.className = 'resumen-filtros__periodo';
    periodo.setAttribute('aria-label', 'Período');
    [{ valor: 'mes', texto: 'Este mes' }, { valor: 'trimestre', texto: 'Este trimestre' }, { valor: 'año', texto: 'Este año' }, { valor: 'rango', texto: 'Rango personalizado' }].forEach(op => {
      const opcion = document.createElement('option');
      opcion.value = op.valor;
      opcion.textContent = op.texto;
      periodo.appendChild(opcion);
    });

    const desde = document.createElement('input');
    desde.type = 'date';
    desde.className = 'resumen-filtros__fecha';
    desde.setAttribute('aria-label', 'Desde');
    desde.hidden = true;

    const hasta = document.createElement('input');
    hasta.type = 'date';
    hasta.className = 'resumen-filtros__fecha';
    hasta.setAttribute('aria-label', 'Hasta');
    hasta.hidden = true;

    const vehiculo = document.createElement('select');
    vehiculo.className = 'resumen-filtros__vehiculo';
    vehiculo.setAttribute('aria-label', 'Vehículo');

    filtros.append(periodo, desde, hasta, vehiculo);
    raiz.appendChild(filtros);

    const indicadores = document.createElement('div');
    indicadores.className = 'resumen-indicadores';
    raiz.appendChild(indicadores);

    const graficas = document.createElement('div');
    graficas.className = 'resumen-graficas';
    raiz.appendChild(graficas);

    const recientes = document.createElement('section');
    recientes.className = 'resumen-recientes';
    recientes.setAttribute('aria-labelledby', 'resumen-recientes-titulo');
    const tituloRecientes = document.createElement('h3');
    tituloRecientes.id = 'resumen-recientes-titulo';
    tituloRecientes.textContent = 'Últimos registros';
    const listaRecientes = document.createElement('ul');
    listaRecientes.className = 'resumen-recientes__lista';
    recientes.append(tituloRecientes, listaRecientes);
    raiz.appendChild(recientes);

    this.raiz = raiz;
    this.elementos = { filtros, periodo, desde, hasta, vehiculo, indicadores, graficas, listaRecientes };
    this.contenedor.appendChild(raiz);

    [
      { clave: 'g01', titulo: 'Gasto mensual por tipo' },
      { clave: 'g02', titulo: 'Distribución por categoría' },
      { clave: 'g03', titulo: 'Rendimiento de combustible' },
      { clave: 'g04', titulo: 'Costo por kilómetro' },
      { clave: 'g05', titulo: 'Comparativa entre vehículos' }
    ].forEach(def => {
      const tarjeta = new ChartCard(graficas, { titulo: def.titulo });
      tarjeta.crear();
      this.componentes[def.clave] = tarjeta;
    });

    this.configurarEventos();

    const previo = this.props.estado;
    if (previo && previo.periodo) {
      this.estado = Object.assign(this.estado, previo);
      this.pintarFiltros();
    }
    this.cargar();
    return raiz;
  }

  // Sincroniza los controles de filtro con el estado.
  pintarFiltros() {
    this.elementos.periodo.value = this.estado.periodo;
    this.elementos.desde.hidden = this.estado.periodo !== 'rango';
    this.elementos.hasta.hidden = this.estado.periodo !== 'rango';
    if (this.estado.desde) this.elementos.desde.value = this.estado.desde.slice(0, 10);
    if (this.estado.hasta) this.elementos.hasta.value = this.estado.hasta.slice(0, 10);
    if (this.estado.vehicleId != null) this.elementos.vehiculo.value = String(this.estado.vehicleId);
  }

  // Carga los datos y pinta indicadores, gráficos y recientes.
  async cargar() {
    const token = ++this.token;
    this.elementos.indicadores.replaceChildren();
    this.elementos.indicadores.appendChild(this.crearCarga());

    const [vehicles, services, parts, fuelLogs] = await Promise.all([
      DB.todos('vehicles'), DB.todos('services'), DB.todos('parts'), DB.todos('fuelLogs')
    ]);
    if (this.destruido || token !== this.token) return;

    this.datos = { vehicles, services, parts, fuelLogs };
    this.render();
  }

  // Pinta todo lo derivado de los datos y el estado actual.
  render() {
    if (!this.datos) return;
    this.pintarVehiculos();
    this.pintarIndicadores();
    this.pintarGraficos();
    this.pintarRecientes();
  }

  // Llena el selector de vehículo conservando la selección.
  pintarVehiculos() {
    const select = this.elementos.vehiculo;
    while (select.firstChild) select.removeChild(select.firstChild);
    const todos = document.createElement('option');
    todos.value = '';
    todos.textContent = 'Todos los vehículos';
    select.appendChild(todos);
    this.datos.vehicles.forEach(v => {
      const opcion = document.createElement('option');
      opcion.value = String(v.id);
      opcion.textContent = v.alias;
      select.appendChild(opcion);
    });
    if (this.estado.vehicleId != null) select.value = String(this.estado.vehicleId);
  }

  // Crea una tarjeta de indicador con etiqueta y valor.
  crearIndicador(etiqueta, valor, extra) {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'indicador' + (extra ? ' indicador--' + extra : '');
    const nombre = document.createElement('span');
    nombre.className = 'indicador__etiqueta';
    nombre.textContent = etiqueta;
    const dato = document.createElement('strong');
    dato.className = 'indicador__valor';
    dato.textContent = valor;
    tarjeta.append(nombre, dato);
    return tarjeta;
  }

  // Indicador de carga mostrado al empezar.
  crearCarga() {
    const carga = document.createElement('div');
    carga.className = 'indicador indicador--carga';
    carga.textContent = 'Calculando…';
    return carga;
  }

  // Pinta las tarjetas de indicadores.
  pintarIndicadores() {
    const t = Totales.calcular(this.datos, this.periodoActual());
    const contenedor = this.elementos.indicadores;
    contenedor.replaceChildren();
    contenedor.appendChild(this.crearIndicador('Gasto total', Dinero.formatear(t.gastoTotal), 'destacado'));
    contenedor.appendChild(this.crearIndicador('Mantenimiento', Dinero.formatear(t.gastoMantenimiento)));
    contenedor.appendChild(this.crearIndicador('Reparación', Dinero.formatear(t.gastoReparacion)));
    contenedor.appendChild(this.crearIndicador('Combustible', Dinero.formatear(t.gastoCombustible)));
    contenedor.appendChild(this.crearIndicador('Kilómetros recorridos', t.kilometros == null ? '—' : Odometro.formatear(t.kilometros)));
    contenedor.appendChild(this.crearIndicador('Costo por kilómetro', t.costoPorKilometro == null ? '—' : Dinero.formatear(t.costoPorKilometro)));
    contenedor.appendChild(this.crearIndicador('Repuestos pendientes', Dinero.formatear(t.repuestosPendientes), 'informativo'));
    contenedor.appendChild(this.crearIndicador('Mayor gasto', t.vehiculoMayorGasto || '—'));
  }

  // Pinta los cinco gráficos (cada uno con su estado vacío).
  pintarGraficos() {
    const p = this.periodoActual();
    this.componentes.g01.dibujar(Graficos.gastoMensual(this.datos, p), 'Sin gastos en este período.');
    this.componentes.g02.dibujar(Graficos.categorias(this.datos, p), 'Sin servicios en este período.');
    this.componentes.g03.dibujar(Graficos.rendimiento(this.datos, p), this.estado.vehicleId == null ? 'Selecciona un vehículo para ver el rendimiento.' : 'Sin cargas suficientes para calcular el rendimiento.');
    this.componentes.g04.dibujar(Graficos.costoKm(this.datos, p), 'Sin datos para calcular el costo por kilómetro.');
    this.componentes.g05.dibujar(Graficos.comparativa(this.datos, p), 'Sin vehículos con gastos en este período.');
  }

  // Pinta los últimos cinco registros (servicios y cargas).
  pintarRecientes() {
    const lista = this.elementos.listaRecientes;
    lista.replaceChildren();
    const registros = Graficos.ultimosRegistros(this.datos);
    if (registros.length === 0) {
      const item = document.createElement('li');
      item.className = 'resumen-recientes__vacio';
      item.textContent = 'Todavía no hay registros.';
      lista.appendChild(item);
      return;
    }
    registros.forEach(r => {
      const item = document.createElement('li');
      item.className = 'registro' + (r.pendiente ? ' registro--pendiente' : '');
      const etiqueta = document.createElement('span');
      etiqueta.className = 'registro__tipo registro__tipo--' + r.tipo;
      etiqueta.textContent = r.tipo === 'servicio' ? 'Servicio' : 'Combustible';
      const cuerpo = document.createElement('div');
      cuerpo.className = 'registro__cuerpo';
      const principal = document.createElement('span');
      principal.className = 'registro__principal';
      principal.textContent = (r.vehiculo || '') + (r.pendiente ? ' · Pendiente' : '');
      const secundario = document.createElement('span');
      secundario.className = 'registro__secundario';
      secundario.textContent = Dinero.formatearFecha(r.fecha);
      const costo = document.createElement('strong');
      costo.className = 'registro__costo';
      costo.textContent = Dinero.formatear(r.costo);
      cuerpo.append(principal, secundario);
      item.append(etiqueta, cuerpo, costo);
      lista.appendChild(item);
    });
  }

  // Registra los cambios de filtros.
  configurarEventos() {
    this.escuchar(this.elementos.periodo, 'change', () => {
      this.estado.periodo = this.elementos.periodo.value;
      this.pintarFiltros();
      this.cargar();
    });
    this.escuchar(this.elementos.desde, 'change', () => {
      this.estado.desde = this.elementos.desde.value ? this.elementos.desde.value + 'T00:00' : null;
      this.cargar();
    });
    this.escuchar(this.elementos.hasta, 'change', () => {
      this.estado.hasta = this.elementos.hasta.value ? this.elementos.hasta.value + 'T23:59' : null;
      this.cargar();
    });
    this.escuchar(this.elementos.vehiculo, 'change', () => {
      this.estado.vehicleId = this.elementos.vehiculo.value ? Number(this.elementos.vehiculo.value) : null;
      this.cargar();
    });
  }

  // Registra un listener y lo guarda para quitarlo en destruir().
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Devuelve el período actual como { desde, hasta, vehicleId }.
  periodoActual() {
    const rango = VistaResumen.rangoPeriodo(this.estado.periodo, this.estado.desde, this.estado.hasta);
    return { desde: rango.desde, hasta: rango.hasta, vehicleId: this.estado.vehicleId };
  }

  // Calcula desde/hasta según el tipo de período, en ISO local.
  static rangoPeriodo(tipo, desde, hasta) {
    if (tipo === 'rango') return { desde: desde || null, hasta: hasta || null };
    const ahora = new Date();
    const y = ahora.getFullYear();
    let inicio, fin;
    if (tipo === 'año') {
      inicio = new Date(y, 0, 1);
      fin = new Date(y, 11, 31, 23, 59);
    } else if (tipo === 'trimestre') {
      const trimestre = Math.floor(ahora.getMonth() / 3);
      inicio = new Date(y, trimestre * 3, 1);
      fin = new Date(y, trimestre * 3 + 3, 0, 23, 59);
    } else {
      inicio = new Date(y, ahora.getMonth(), 1);
      fin = new Date(y, ahora.getMonth() + 1, 0, 23, 59);
    }
    return { desde: Graficos.iso(inicio), hasta: Graficos.iso(fin) };
  }

  // Libera los gráficos, los listeners y saca su elemento del DOM.
  destruir() {
    this.destruido = true;
    this.token++;
    Object.values(this.componentes).forEach(c => c.destruir());
    this.componentes = {};
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
    this.elementos = {};
  }

  // Devuelve los filtros para restaurar la vista al volver.
  obtenerEstado() {
    return {
      periodo: this.estado.periodo,
      desde: this.estado.desde,
      hasta: this.estado.hasta,
      vehicleId: this.estado.vehicleId
    };
  }
}
