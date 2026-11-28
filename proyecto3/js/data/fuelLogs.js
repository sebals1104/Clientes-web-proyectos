// Store de cargas de combustible (#52)
//
// CRUD de cargas de combustible sobre IndexedDB. Permite registrar litros,
// precio unitario, odómetro y si fue tanque lleno. El costo total se calcula
// automáticamente pero puede editarse si la factura difiere.
// Al registrar una carga con odómetro superior al actual del vehículo, se
// actualiza de forma monotónica el odómetro del vehículo en una transacción.
const FuelLogs = {
  // Convierte los datos sueltos en una carga de combustible con tipos correctos.
  normalizar(datos) {
    const d = datos || {};
    const liters = Math.max(0, Number(d.liters) || 0);
    const unitPrice = Math.max(0, Number(d.unitPrice != null ? d.unitPrice : d.pricePerLiter) || 0);
    const totalCalculado = Dinero.redondear(liters * unitPrice);
    const totalCost = (d.totalCost != null && !isNaN(Number(d.totalCost)) && Number(d.totalCost) >= 0)
      ? Dinero.redondear(Number(d.totalCost))
      : totalCalculado;

    return {
      vehicleId: Number(d.vehicleId) || 0,
      date: d.date || new Date().toISOString(),
      odometer: Odometro.normalizar(d.odometer),
      liters,
      unitPrice: Dinero.redondear(unitPrice),
      totalCost,
      fullTank: d.fullTank !== false,
      gasStation: String(d.gasStation || d.station || '').trim(),
      fuelType: String(d.fuelType || '').trim(),
      notes: String(d.notes || '').trim()
    };
  },

  // Valida los campos obligatorios y sus rangos; lanza un mensaje específico.
  validar(carga) {
    if (!carga.vehicleId) {
      throw new Error('La carga de combustible debe tener un vehículo asociado.');
    }
    if (!carga.date) {
      throw new Error('La fecha de la carga es obligatoria.');
    }
    const fecha = new Date(carga.date);
    if (!isNaN(fecha) && fecha > new Date()) {
      throw new Error('La fecha de la carga no puede ser futura.');
    }
    if (carga.liters <= 0) {
      throw new Error('La cantidad de litros debe ser mayor a 0.');
    }
    if (!Dinero.esImporteValido(carga.unitPrice)) {
      throw new Error('El precio unitario no puede ser negativo.');
    }
    if (!Dinero.esImporteValido(carga.totalCost)) {
      throw new Error('El costo total no puede ser negativo.');
    }
    if (carga.odometer < 0) {
      throw new Error('El odómetro no puede ser negativo.');
    }
  },

  // Actualiza el odómetro del vehículo si la lectura de la carga es superior.
  async actualizarOdometroEnTx(stores, vehicleId, lectura, esNueva) {
    const vehiculo = await pedir(stores.vehicles.get(Number(vehicleId)));
    if (!vehiculo) throw new Error('El vehículo de la carga no existe.');
    const actual = Odometro.normalizar(vehiculo.currentOdometer);
    const nueva = Odometro.normalizar(lectura);
    if (esNueva) Odometro.validarNueva(nueva, actual, 'El odómetro de la carga');
    if (nueva > actual) {
      vehiculo.currentOdometer = nueva;
      vehiculo.updatedAt = new Date().toISOString();
      await pedir(stores.vehicles.put(vehiculo));
    }
  },

  // Crea una carga de combustible y actualiza el odómetro del vehículo.
  async crear(datos) {
    const carga = FuelLogs.normalizar(datos);
    FuelLogs.validar(carga);
    const ahora = new Date().toISOString();
    carga.createdAt = ahora;
    carga.updatedAt = ahora;

    const id = await DB.enTransaccion(['fuelLogs', 'vehicles'], 'readwrite', async stores => {
      const nuevoId = await pedir(stores.fuelLogs.add(carga));
      await FuelLogs.actualizarOdometroEnTx(stores, carga.vehicleId, carga.odometer, true);
      return nuevoId;
    });

    return Object.assign(carga, { id });
  },

  // Guarda los cambios de una carga de combustible existente.
  async actualizar(id, datos) {
    const actual = await FuelLogs.obtener(Number(id));
    if (!actual) throw new Error('La carga de combustible no existe.');

    const carga = FuelLogs.normalizar(Object.assign({}, actual, datos));
    FuelLogs.validar(carga);
    carga.id = actual.id;
    carga.createdAt = actual.createdAt;
    carga.updatedAt = new Date().toISOString();

    await DB.enTransaccion(['fuelLogs', 'vehicles'], 'readwrite', async stores => {
      await pedir(stores.fuelLogs.put(carga));
      await FuelLogs.actualizarOdometroEnTx(stores, carga.vehicleId, carga.odometer, false);
    });

    return carga;
  },

  // Elimina una carga de combustible.
  async eliminar(id) {
    return DB.enTransaccion('fuelLogs', 'readwrite', async stores => {
      const carga = await pedir(stores.fuelLogs.get(Number(id)));
      if (!carga) throw new Error('La carga de combustible no existe.');
      await pedir(stores.fuelLogs.delete(Number(id)));
      return carga;
    });
  },

  // Devuelve una carga de combustible por id o null si no existe.
  async obtener(id) {
    const carga = await DB.obtener('fuelLogs', Number(id));
    return carga || null;
  },

  // Devuelve las cargas de combustible que cumplen los filtros.
  async listar(filtros = {}) {
    const todas = await DB.todos('fuelLogs');
    return todas
      .filter(c => FuelLogs.coincide(c, filtros))
      .sort(FuelLogs.ordenar);
  },

  // Comprueba si una carga coincide con los filtros.
  coincide(carga, f) {
    if (f.vehicleId && Number(carga.vehicleId) !== Number(f.vehicleId)) return false;
    if (f.desde && carga.date && carga.date < f.desde) return false;
    if (f.hasta && carga.date && carga.date > f.hasta) return false;
    if (f.fullTank !== undefined && f.fullTank !== null && carga.fullTank !== Boolean(f.fullTank)) return false;
    if (f.texto) {
      const q = f.texto.toLowerCase().trim();
      const campos = [carga.gasStation, carga.fuelType, carga.notes].join(' ').toLowerCase();
      if (!campos.includes(q)) return false;
    }
    return true;
  },

  // Ordena por fecha descendente, luego por odómetro descendente.
  ordenar(a, b) {
    if (a.date !== b.date) return (a.date < b.date) ? 1 : -1;
    if (a.odometer !== b.odometer) return (b.odometer || 0) - (a.odometer || 0);
    return (b.id || 0) - (a.id || 0);
  },

  // Calcula los totales acumulados de una lista de cargas (o las que coincidan con filtros).
  async totalesPeriodo(cargasOFiltros) {
    const lista = Array.isArray(cargasOFiltros)
      ? cargasOFiltros
      : await FuelLogs.listar(cargasOFiltros || {});

    const totalLitros = lista.reduce((suma, c) => suma + (Number(c.liters) || 0), 0);
    const totalGasto = lista.reduce((suma, c) => suma + (Number(c.totalCost) || 0), 0);
    const cargasLlenas = lista.filter(c => c.fullTank).length;
    const precioPromedioPorLitro = totalLitros > 0 ? (totalGasto / totalLitros) : 0;

    return {
      cantidad: lista.length,
      cargasLlenas,
      totalLitros: Math.round((totalLitros + Number.EPSILON) * 100) / 100,
      totalGasto: Dinero.redondear(totalGasto),
      precioPromedioPorLitro: Dinero.redondear(precioPromedioPorLitro)
    };
  }
};

// Alias en español para mantener consistencia con Vehiculos, Servicios y Repuestos
const Cargas = FuelLogs;
