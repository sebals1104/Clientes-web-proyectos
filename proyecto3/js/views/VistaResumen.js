// Vista de Resumen (dashboard) (#69)
//
// Página principal con indicadores, cinco gráficos (Chart.js) y los últimos
// registros. Tiene filtros de período (mes por defecto, trimestre, año o rango)
// y de vehículo (uno o todos). Los totales se recalculan al abrir la vista y al
// cambiar los filtros; los gráficos se destruyen al salir.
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

    // Cabecera con filtros.
    const titulo = document.createElement('h2');
    titulo.id = 'resumen-titulo';
    titulo.textContent = 'Resumen';
    raiz.appendChild(titulo);

    const filtros = document.createElement('div');
    filtros.className = 'resumen-filtros';

    const periodo = document.createElement('select');
    periodo.className = 'resumen-filtros__periodo';
    periodo.setAttribute('aria-label', 'Período');
    ['mes', 'trimestre', 'año', 'rango'].forEach(valor => {
      const opcion = document.createElement('option');
      opcion.value = valor;
      opcion.textContent = { mes: 'Este mes', trimestre: 'Este trimestre', año: 'Este año', rango: 'Rango personalizado' }[valor];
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

    // Indicadores.
    const indicadores = document.createElement('div');
    indicadores.className = 'resumen-indicadores';
    raiz.appendChild(indicadores);

    // Gráficos (cinco tarjetas).
    const graficas = document.createElement('div');
    graficas.className = 'resumen-graficas';
    raiz.appendChild(graficas);

    // Últimos registros.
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

    // Monta las cinco tarjetas de gráfico.
    const definiciones = [
      { clave: 'g01', titulo: 'Gasto mensual por tipo' },
      { clave: 'g02', titulo: 'Distribución por categoría' },
      { clave: 'g03', titulo: 'Rendimiento de combustible' },
      { clave: 'g04', titulo: 'Costo por kilómetro' },
      { clave: 'g05', titulo: 'Comparativa entre vehículos' }
    ];
    definiciones.forEach(def => {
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

  // Crea un indicador de carga reutilizado al empezar.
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
    this.componentes.g01.dibujar(VistaResumen.graficoGastoMensual(this.datos, p), 'Sin gastos en este período.');
    this.componentes.g02.dibujar(VistaResumen.graficoCategorias(this.datos, p), 'Sin servicios en este período.');
    this.componentes.g03.dibujar(VistaResumen.graficoRendimiento(this.datos, p), this.estado.vehicleId == null ? 'Selecciona un vehículo para ver el rendimiento.' : 'Sin cargas suficientes para calcular el rendimiento.');
    this.componentes.g04.dibujar(VistaResumen.graficoCostoKm(this.datos, p), 'Sin datos para calcular el costo por kilómetro.');
    this.componentes.g05.dibujar(VistaResumen.graficoComparativa(this.datos, p), 'Sin vehículos con gastos en este período.');
  }

  // Pinta los últimos cinco registros (servicios y cargas).
  pintarRecientes() {
    const lista = this.elementos.listaRecientes;
    lista.replaceChildren();
    const registros = VistaResumen.ultimosRegistros(this.datos);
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
    return { desde: VistaResumen.iso(inicio), hasta: VistaResumen.iso(fin) };
  }

  // Formatea una fecha en ISO local YYYY-MM-DDTHH:mm.
  static iso(fecha) {
    const p = n => String(n).padStart(2, '0');
    return fecha.getFullYear() + '-' + p(fecha.getMonth() + 1) + '-' + p(fecha.getDate()) + 'T' + p(fecha.getHours()) + ':' + p(fecha.getMinutes());
  }

  // Lista de meses (etiqueta + clave) dentro del período.
  static meses(desde, hasta) {
    const meses = [];
    const inicio = new Date(desde);
    const fin = new Date(hasta);
    while (inicio <= fin) {
      const clave = inicio.getFullYear() + '-' + String(inicio.getMonth() + 1).padStart(2, '0');
      const etiqueta = inicio.toLocaleDateString('es', { month: 'short', year: 'numeric' });
      meses.push({ clave, etiqueta });
      inicio.setMonth(inicio.getMonth() + 1);
    }
    return meses;
  }

  // Mapa de partes por id y costo de un servicio.
  static conPartes(datos) {
    const porParte = {};
    datos.parts.forEach(p => { porParte[p.id] = p; });
    return porParte;
  }

  // Lee un color desde los tokens (sin colores literales en el código).
  static color(token) {
    return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  }

  // Paleta de colores del tema para los gráficos categóricos.
  static paleta() {
    return ['--color-primario', '--color-acento', '--color-info', '--color-exito', '--color-aviso', '--color-error']
      .map(t => VistaResumen.color(t));
  }

  /* ---------- Gráficos (devuelven config o null) ---------- */

  // G-01: gasto mensual por tipo (barras apiladas).
  static graficoGastoMensual(datos, p) {
    const meses = VistaResumen.meses(p.desde, p.hasta);
    const porParte = VistaResumen.conPartes(datos);
    const enPeriodo = s => s.status === 'completed' && Totales.enPeriodo(s, p.desde, p.hasta);
    const delMes = (registro, mes) => String(registro.date).slice(0, 7) === mes.clave;
    const servicios = datos.services.filter(s => enPeriodo(s) && (!p.vehicleId || Number(s.vehicleId) === Number(p.vehicleId)));
    const cargas = datos.fuelLogs.filter(f => Totales.enPeriodo(f, p.desde, p.hasta) && (!p.vehicleId || Number(f.vehicleId) === Number(p.vehicleId)));

    const mantenimiento = meses.map(m => VistaResumen.sumaServicios(servicios, porParte, 'maintenance', m));
    const reparacion = meses.map(m => VistaResumen.sumaServicios(servicios, porParte, 'repair', m));
    const combustible = meses.map(m => Dinero.redondear(cargas.filter(f => delMes(f, m)).reduce((s, f) => s + (Number(f.totalCost) || 0), 0)));

    if (![].concat(mantenimiento, reparacion, combustible).some(v => v > 0)) return null;
    return {
      type: 'bar',
      data: {
        labels: meses.map(m => m.etiqueta),
        datasets: [
          { label: 'Mantenimiento', data: mantenimiento, backgroundColor: VistaResumen.color('--color-primario') },
          { label: 'Reparación', data: reparacion, backgroundColor: VistaResumen.color('--color-acento') },
          { label: 'Combustible', data: combustible, backgroundColor: VistaResumen.color('--color-info') }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }
    };
  }

  // Suma el costo de los servicios completados de un tipo en un mes.
  static sumaServicios(servicios, porParte, tipo, mes) {
    return Dinero.redondear(
      servicios
        .filter(s => s.type === tipo && String(s.date).slice(0, 7) === mes.clave)
        .reduce((suma, s) => suma + Totales.costoServicio(s, porParte), 0)
    );
  }

  // G-02: distribución por categoría (dona).
  static graficoCategorias(datos, p) {
    const porParte = VistaResumen.conPartes(datos);
    const servicios = datos.services.filter(s => s.status === 'completed' && Totales.enPeriodo(s, p.desde, p.hasta) && (!p.vehicleId || Number(s.vehicleId) === Number(p.vehicleId)));
    const porCategoria = {};
    servicios.forEach(s => {
      const clave = s.category || 'General';
      porCategoria[clave] = (porCategoria[clave] || 0) + Totales.costoServicio(s, porParte);
    });
    const categorias = Object.keys(porCategoria).filter(c => porCategoria[c] > 0);
    if (categorias.length === 0) return null;
    const paleta = VistaResumen.paleta();
    return {
      type: 'doughnut',
      data: {
        labels: categorias,
        datasets: [{ data: categorias.map(c => Dinero.redondear(porCategoria[c])), backgroundColor: categorias.map((_, i) => paleta[i % paleta.length]) }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    };
  }

  // G-03: rendimiento de combustible (líneas), solo del vehículo seleccionado.
  static graficoRendimiento(datos, p) {
    if (p.vehicleId == null) return null;
    const cargas = datos.fuelLogs.filter(f => Number(f.vehicleId) === Number(p.vehicleId));
    const datosGrafico = Rendimiento.datosGrafico(cargas);
    if (!datosGrafico || !datosGrafico.datasets || !datosGrafico.datasets[0].data.some(v => v != null)) return null;
    datosGrafico.datasets[0].borderColor = VistaResumen.color('--color-primario');
    datosGrafico.datasets[0].backgroundColor = VistaResumen.color('--color-primario');
    return { type: 'line', data: datosGrafico, options: { responsive: true, maintainAspectRatio: false } };
  }

  // G-04: costo por kilómetro mes a mes (líneas).
  static graficoCostoKm(datos, p) {
    const meses = VistaResumen.meses(p.desde, p.hasta);
    const etiquetas = [];
    const valores = [];
    meses.forEach(m => {
      const inicio = m.clave + '-01T00:00';
      const fin = new Date(Number(m.clave.slice(0, 4)), Number(m.clave.slice(5, 7)), 0, 23, 59);
      const finIso = VistaResumen.iso(fin);
      const total = Totales.calcular(datos, { desde: inicio, hasta: finIso, vehicleId: p.vehicleId });
      if (total.kilometros != null && total.kilometros > 0) {
        etiquetas.push(m.etiqueta);
        valores.push(Dinero.redondear(total.gastoTotal / total.kilometros));
      }
    });
    if (valores.length === 0) return null;
    return {
      type: 'line',
      data: {
        labels: etiquetas,
        datasets: [{ label: 'Costo por km', data: valores, tension: 0.2, borderColor: VistaResumen.color('--color-primario'), backgroundColor: VistaResumen.color('--color-primario') }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    };
  }

  // G-05: comparativa entre vehículos (barras agrupadas).
  static graficoComparativa(datos, p) {
    const porParte = VistaResumen.conPartes(datos);
    const etiquetas = [];
    const gastos = [];
    const cantidades = [];
    datos.vehicles.forEach(v => {
      if (p.vehicleId && Number(v.id) !== Number(p.vehicleId)) return;
      const servicios = datos.services.filter(s => Number(s.vehicleId) === Number(v.id) && s.status === 'completed' && Totales.enPeriodo(s, p.desde, p.hasta));
      const cargas = datos.fuelLogs.filter(f => Number(f.vehicleId) === Number(v.id) && Totales.enPeriodo(f, p.desde, p.hasta));
      const gasto = servicios.reduce((s, sv) => s + Totales.costoServicio(sv, porParte), 0) + cargas.reduce((s, c) => s + (Number(c.totalCost) || 0), 0);
      if (gasto > 0 || servicios.length > 0) {
        etiquetas.push(v.alias);
        gastos.push(Dinero.redondear(gasto));
        cantidades.push(servicios.length);
      }
    });
    if (etiquetas.length === 0) return null;
    return {
      type: 'bar',
      data: {
        labels: etiquetas,
        datasets: [
          { label: 'Gasto total', data: gastos, backgroundColor: VistaResumen.color('--color-primario') },
          { label: 'Servicios', data: cantidades, backgroundColor: VistaResumen.color('--color-info') }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false }
    };
  }

  // Últimos cinco registros (servicios y cargas) ordenados por fecha descendente.
  static ultimosRegistros(datos) {
    const porParte = VistaResumen.conPartes(datos);
    const alias = {};
    datos.vehicles.forEach(v => { alias[v.id] = v.alias; });
    const registros = [];
    datos.services.forEach(s => {
      registros.push({
        tipo: 'servicio',
        fecha: s.date,
        createdAt: s.createdAt || '',
        vehiculo: alias[s.vehicleId] || 'Vehículo',
        costo: s.status === 'completed' ? Totales.costoServicio(s, porParte) : 0,
        pendiente: s.status === 'pending'
      });
    });
    datos.fuelLogs.forEach(f => {
      registros.push({
        tipo: 'combustible',
        fecha: f.date,
        createdAt: f.createdAt || '',
        vehiculo: alias[f.vehicleId] || 'Vehículo',
        costo: Number(f.totalCost) || 0,
        pendiente: false
      });
    });
    registros.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.createdAt).localeCompare(String(a.createdAt)));
    return registros.slice(0, 5);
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
