// Configuraciones de los gráficos del Resumen (#69)
//
// Construye las configuraciones de Chart.js de los cinco gráficos del
// dashboard a partir de los datos ya leídos. Los colores salen de los tokens
// de tema (sin colores literales). Es lógica de presentación del Resumen,
// separada de la vista para mantener los archivos cortos.
const Graficos = {
  // Formatea una fecha en ISO local YYYY-MM-DDTHH:mm.
  iso(fecha) {
    const p = n => String(n).padStart(2, '0');
    return fecha.getFullYear() + '-' + p(fecha.getMonth() + 1) + '-' + p(fecha.getDate()) + 'T' + p(fecha.getHours()) + ':' + p(fecha.getMinutes());
  },

  // Lista de meses (etiqueta + clave) dentro del período.
  meses(desde, hasta) {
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
  },

  // Lee un color desde los tokens de tema.
  color(token) {
    return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  },

  // Paleta de colores del tema para los gráficos categóricos.
  paleta() {
    return ['--color-primario', '--color-acento', '--color-info', '--color-exito', '--color-aviso', '--color-error']
      .map(t => Graficos.color(t));
  },

  // Mapa de partes por id.
  conPartes(datos) {
    const porParte = {};
    datos.parts.forEach(p => { porParte[p.id] = p; });
    return porParte;
  },

  // Suma el costo de los servicios completados de un tipo en un mes.
  sumaServicios(servicios, porParte, tipo, mes) {
    return Dinero.redondear(
      servicios
        .filter(s => s.type === tipo && String(s.date).slice(0, 7) === mes.clave)
        .reduce((suma, s) => suma + Totales.costoServicio(s, porParte), 0)
    );
  },

  // G-01: gasto mensual por tipo (barras apiladas).
  gastoMensual(datos, p) {
    const meses = Graficos.meses(p.desde, p.hasta);
    const porParte = Graficos.conPartes(datos);
    const servicios = datos.services.filter(s => s.status === 'completed' && Totales.enPeriodo(s, p.desde, p.hasta) && (!p.vehicleId || Number(s.vehicleId) === Number(p.vehicleId)));
    const cargas = datos.fuelLogs.filter(f => Totales.enPeriodo(f, p.desde, p.hasta) && (!p.vehicleId || Number(f.vehicleId) === Number(p.vehicleId)));

    const mantenimiento = meses.map(m => Graficos.sumaServicios(servicios, porParte, 'maintenance', m));
    const reparacion = meses.map(m => Graficos.sumaServicios(servicios, porParte, 'repair', m));
    const combustible = meses.map(m => Dinero.redondear(cargas.filter(f => String(f.date).slice(0, 7) === m.clave).reduce((s, f) => s + (Number(f.totalCost) || 0), 0)));

    if (![].concat(mantenimiento, reparacion, combustible).some(v => v > 0)) return null;
    return {
      type: 'bar',
      data: {
        labels: meses.map(m => m.etiqueta),
        datasets: [
          { label: 'Mantenimiento', data: mantenimiento, backgroundColor: Graficos.color('--color-primario') },
          { label: 'Reparación', data: reparacion, backgroundColor: Graficos.color('--color-acento') },
          { label: 'Combustible', data: combustible, backgroundColor: Graficos.color('--color-info') }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }
    };
  },

  // G-02: distribución por categoría (dona).
  categorias(datos, p) {
    const porParte = Graficos.conPartes(datos);
    const servicios = datos.services.filter(s => s.status === 'completed' && Totales.enPeriodo(s, p.desde, p.hasta) && (!p.vehicleId || Number(s.vehicleId) === Number(p.vehicleId)));
    const porCategoria = {};
    servicios.forEach(s => {
      const clave = s.category || 'General';
      porCategoria[clave] = (porCategoria[clave] || 0) + Totales.costoServicio(s, porParte);
    });
    const categorias = Object.keys(porCategoria).filter(c => porCategoria[c] > 0);
    if (categorias.length === 0) return null;
    const paleta = Graficos.paleta();
    return {
      type: 'doughnut',
      data: {
        labels: categorias,
        datasets: [{ data: categorias.map(c => Dinero.redondear(porCategoria[c])), backgroundColor: categorias.map((_, i) => paleta[i % paleta.length]) }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    };
  },

  // G-03: rendimiento de combustible (líneas), solo del vehículo seleccionado.
  rendimiento(datos, p) {
    if (p.vehicleId == null) return null;
    const cargas = datos.fuelLogs.filter(f => Number(f.vehicleId) === Number(p.vehicleId));
    const datosGrafico = Rendimiento.datosGrafico(cargas);
    if (!datosGrafico || !datosGrafico.datasets || !datosGrafico.datasets[0].data.some(v => v != null)) return null;
    datosGrafico.datasets[0].borderColor = Graficos.color('--color-primario');
    datosGrafico.datasets[0].backgroundColor = Graficos.color('--color-primario');
    return { type: 'line', data: datosGrafico, options: { responsive: true, maintainAspectRatio: false } };
  },

  // G-04: costo por kilómetro mes a mes (líneas).
  costoKm(datos, p) {
    const meses = Graficos.meses(p.desde, p.hasta);
    const etiquetas = [];
    const valores = [];
    meses.forEach(m => {
      const inicio = m.clave + '-01T00:00';
      const fin = Graficos.iso(new Date(Number(m.clave.slice(0, 4)), Number(m.clave.slice(5, 7)), 0, 23, 59));
      const total = Totales.calcular(datos, { desde: inicio, hasta: fin, vehicleId: p.vehicleId });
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
        datasets: [{ label: 'Costo por km', data: valores, tension: 0.2, borderColor: Graficos.color('--color-primario'), backgroundColor: Graficos.color('--color-primario') }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    };
  },

  // G-05: comparativa entre vehículos (barras agrupadas).
  comparativa(datos, p) {
    const porParte = Graficos.conPartes(datos);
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
          { label: 'Gasto total', data: gastos, backgroundColor: Graficos.color('--color-primario') },
          { label: 'Servicios', data: cantidades, backgroundColor: Graficos.color('--color-info') }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false }
    };
  },

  // Últimos cinco registros (servicios y cargas) ordenados por fecha descendente.
  ultimosRegistros(datos) {
    const porParte = Graficos.conPartes(datos);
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
};
