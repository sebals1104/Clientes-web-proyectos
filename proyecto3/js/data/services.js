// Store de servicios (mantenimientos y reparaciones) (#50)
//
// CRUD de servicios sobre IndexedDB: tareas embebidas, repuestos usados
// (partsUsed con el costo del momento de uso), estado pendiente/completado y
// costo total calculado. Al guardar descuenta stock del inventario; al quitar
// partes, reducir cantidades o eliminar el servicio, repone stock. Todas las
// operaciones que tocan servicios y repuestos van en una sola transacción.
const Servicios = {
  // Convierte los datos sueltos en un servicio con tipos correctos.
  normalizar(datos) {
    const d = datos || {};
    return {
      vehicleId: Number(d.vehicleId) || 0,
      type: d.type === 'repair' ? 'repair' : 'maintenance',
      category: String(d.category || '').trim(),
      date: d.date || null,
      odometer: Math.floor(Number(d.odometer) || 0),
      workshop: String(d.workshop || '').trim(),
      description: String(d.description || '').trim(),
      tasks: Array.isArray(d.tasks) ? d.tasks.map(tarea => ({
        name: String(tarea.name || '').trim(),
        cost: Number(tarea.cost) || 0,
        notes: String(tarea.notes || '').trim()
      })) : [],
      partsUsed: Array.isArray(d.partsUsed) ? d.partsUsed.map(uso => ({
        partId: Number(uso.partId),
        name: String(uso.name || '').trim(),
        quantity: Math.max(0, Math.floor(Number(uso.quantity) || 0)),
        unitCost: Dinero.redondear(Number(uso.unitCost) || 0),
        totalCost: uso.totalCost != null
          ? Dinero.redondear(Number(uso.totalCost))
          : Dinero.redondear((Number(uso.unitCost) || 0) * (Number(uso.quantity) || 0))
      })).filter(uso => Number.isInteger(uso.partId) && uso.partId > 0 && uso.quantity > 0) : [],
      laborCost: Number(d.laborCost) || 0,
      status: d.status === 'pending' ? 'pending' : 'completed',
      completedAt: d.completedAt || null,
      notes: String(d.notes || '').trim()
    };
  },

  // Valida los campos obligatorios y sus reglas; lanza un mensaje específico.
  validar(servicio) {
    if (!servicio.vehicleId) throw new Error('El servicio debe tener un vehículo.');
    if (!servicio.date) throw new Error('El servicio debe tener una fecha.');
    if (servicio.status === 'completed') {
      const fecha = new Date(servicio.date);
      if (!isNaN(fecha) && fecha > new Date()) throw new Error('La fecha del servicio no puede ser futura.');
    }
    if (servicio.odometer < 0) throw new Error('El odómetro no puede ser negativo.');
    if (servicio.tasks.length === 0 && !servicio.description) {
      throw new Error('El servicio necesita al menos una tarea o una descripción.');
    }
    if (servicio.laborCost < 0) throw new Error('La mano de obra no puede ser negativa.');
    servicio.tasks.forEach(tarea => {
      if (tarea.cost < 0) throw new Error('El costo de una tarea no puede ser negativo.');
      if (!tarea.name) throw new Error('Cada tarea debe tener un nombre.');
    });
  },

  // Convierte los snapshots de uso en la lista mínima { partId, quantity }.
  aUsos(partsUsed) {
    return (partsUsed || [])
      .map(uso => ({ partId: Number(uso.partId), quantity: Math.max(0, Math.floor(Number(uso.quantity) || 0)) }))
      .filter(uso => Number.isInteger(uso.partId) && uso.partId > 0 && uso.quantity > 0);
  },

  // Agrupa por partId sumando cantidades repetidas; devuelve un Map ordenado.
  agruparUsos(lista) {
    const mapa = new Map();
    (lista || []).forEach(uso => {
      const partId = Number(uso.partId);
      const cantidad = Math.max(0, Math.floor(Number(uso.quantity) || 0));
      if (!Number.isInteger(partId) || partId <= 0 || cantidad <= 0) return;
      mapa.set(partId, (mapa.get(partId) || 0) + cantidad);
    });
    return mapa;
  },

  // Reconcilia el stock con los usos deseados y devuelve los snapshots finales.
  // Mantiene el costo unitario original de las partes que ya estaban en el servicio.
  async consumirUsos(stores, deseados, previos) {
    const restantes = new Map();
    (previos || []).forEach(uso => {
      const partId = Number(uso.partId);
      if (Number.isInteger(partId) && partId > 0) restantes.set(partId, uso);
    });

    const resultado = [];
    for (const [partId, cantidad] of deseados) {
      const previo = restantes.get(partId);
      if (previo) {
        restantes.delete(partId);
        const delta = cantidad - (Number(previo.quantity) || 0);
        if (delta !== 0) await Repuestos.ajustarStockTx(stores, partId, -delta);
        const unitario = Number(previo.unitCost) || 0;
        resultado.push({
          partId,
          name: previo.name,
          quantity: cantidad,
          unitCost: unitario,
          totalCost: Dinero.redondear(unitario * cantidad)
        });
      } else {
        const item = await Repuestos.ajustarStockTx(stores, partId, -cantidad);
        if (!item) throw new Error('El repuesto ya no está en el inventario.');
        const unitario = Number(item.unitCost) || 0;
        resultado.push({
          partId,
          name: item.name,
          quantity: cantidad,
          unitCost: unitario,
          totalCost: Dinero.redondear(unitario * cantidad)
        });
      }
    }

    // Partes que ya no se usan: se repone su stock si el ítem sigue existiendo.
    for (const [partId, previo] of restantes) {
      await Repuestos.ajustarStockTx(stores, partId, Number(previo.quantity) || 0);
    }
    return resultado;
  },

  // Actualiza el odómetro del vehículo dentro de la transacción. Una lectura
  // nueva (al crear) no puede ser menor al actual; una mayor lo sube.
  async actualizarOdometroEnTx(stores, vehicleId, lectura, esNueva) {
    const vehiculo = await pedir(stores.vehicles.get(Number(vehicleId)));
    if (!vehiculo) throw new Error('El vehículo del servicio no existe.');
    const actual = Odometro.normalizar(vehiculo.currentOdometer);
    const nueva = Odometro.normalizar(lectura);
    if (esNueva) Odometro.validarNueva(nueva, actual, 'El odómetro del servicio');
    if (nueva > actual) {
      vehiculo.currentOdometer = nueva;
      vehiculo.updatedAt = new Date().toISOString();
      await pedir(stores.vehicles.put(vehiculo));
    }
  },

  // Costo total: tareas + mano de obra + repuestos usados, redondeado al final.
  calcularTotal(servicio) {
    const tareas = (servicio.tasks || []).reduce((suma, t) => suma + (Number(t.cost) || 0), 0);
    const labor = Number(servicio.laborCost) || 0;
    const partes = (servicio.partsUsed || []).reduce((suma, p) => suma + (Number(p.totalCost) || 0), 0);
    return Dinero.redondear(tareas + labor + partes);
  },

  // Devuelve una copia del servicio con su costo total recién calculado.
  conTotal(servicio) {
    return Object.assign({}, servicio, { totalCost: Servicios.calcularTotal(servicio) });
  },

  // Crea un servicio, descuenta los repuestos usados y actualiza el odómetro.
  async crear(datos) {
    const servicio = Servicios.normalizar(datos);
    Servicios.validar(servicio);
    const ahora = new Date().toISOString();
    servicio.createdAt = ahora;
    servicio.updatedAt = ahora;
    if (servicio.status === 'completed' && !servicio.completedAt) servicio.completedAt = ahora;

    const id = await DB.enTransaccion(['services', 'vehicles', 'parts'], 'readwrite', async stores => {
      const deseados = Servicios.agruparUsos(datos.partsUsed);
      servicio.partsUsed = await Servicios.consumirUsos(stores, deseados, []);
      servicio.totalCost = Servicios.calcularTotal(servicio);
      const nuevoId = await pedir(stores.services.add(servicio));
      await Servicios.actualizarOdometroEnTx(stores, servicio.vehicleId, servicio.odometer, true);
      return nuevoId;
    });
    return Object.assign(servicio, { id });
  },

  // Guarda los cambios de un servicio y reconcilia el stock de sus repuestos.
  async actualizar(id, datos) {
    const actual = await DB.obtener('services', Number(id));
    if (!actual) throw new Error('El servicio no existe.');
    const servicio = Servicios.normalizar(Object.assign({}, actual, datos));
    Servicios.validar(servicio);
    servicio.id = actual.id;
    servicio.createdAt = actual.createdAt;
    servicio.updatedAt = new Date().toISOString();

    await DB.enTransaccion(['services', 'vehicles', 'parts'], 'readwrite', async stores => {
      const crudo = datos.partsUsed === undefined ? actual.partsUsed : datos.partsUsed;
      const deseados = Servicios.agruparUsos(crudo);
      servicio.partsUsed = await Servicios.consumirUsos(stores, deseados, actual.partsUsed || []);
      servicio.totalCost = Servicios.calcularTotal(servicio);
      await pedir(stores.services.put(servicio));
      await Servicios.actualizarOdometroEnTx(stores, servicio.vehicleId, servicio.odometer, false);
    });
    return servicio;
  },

  // Cambia el estado entre pendiente y completado; registra la finalización.
  async cambiarEstado(id, status) {
    const servicio = await Servicios.obtener(Number(id));
    if (!servicio) throw new Error('El servicio no existe.');
    servicio.status = status === 'pending' ? 'pending' : 'completed';
    servicio.completedAt = servicio.status === 'completed'
      ? (servicio.completedAt || new Date().toISOString())
      : null;
    servicio.updatedAt = new Date().toISOString();
    await DB.poner('services', servicio);
    return servicio;
  },

  // Elimina un servicio y repone el stock de los repuestos que usaba.
  async eliminar(id) {
    return DB.enTransaccion(['services', 'parts'], 'readwrite', async stores => {
      const servicio = await pedir(stores.services.get(Number(id)));
      if (!servicio) throw new Error('El servicio no existe.');
      for (const uso of (servicio.partsUsed || [])) {
        await Repuestos.ajustarStockTx(stores, uso.partId, Number(uso.quantity) || 0);
      }
      stores.services.delete(Number(id));
      return servicio;
    });
  },

  // Agrega unidades de un repuesto del inventario al servicio.
  async agregarRepuesto(serviceId, partId, cantidad = 1) {
    const actual = await Servicios.obtener(Number(serviceId));
    if (!actual) throw new Error('El servicio no existe.');
    const unidades = Math.max(1, Math.floor(Number(cantidad) || 1));
    const usos = Servicios.aUsos(actual.partsUsed);
    const existente = usos.find(uso => uso.partId === Number(partId));
    if (existente) existente.quantity += unidades;
    else usos.push({ partId: Number(partId), quantity: unidades });
    return Servicios.actualizar(serviceId, { partsUsed: usos });
  },

  // Quita un repuesto del servicio y repone su stock.
  async quitarRepuesto(serviceId, partId) {
    const actual = await Servicios.obtener(Number(serviceId));
    if (!actual) throw new Error('El servicio no existe.');
    const usos = Servicios.aUsos(actual.partsUsed).filter(uso => uso.partId !== Number(partId));
    return Servicios.actualizar(serviceId, { partsUsed: usos });
  },

  // Devuelve un servicio con su costo total recién calculado, o null.
  async obtener(id) {
    const servicio = await DB.obtener('services', Number(id));
    return servicio ? Servicios.conTotal(servicio) : null;
  },

  // Devuelve los servicios que cumplen los filtros, con su costo total.
  async listar(filtros = {}) {
    const todos = await DB.todos('services');
    return todos
      .filter(s => Servicios.coincide(s, filtros))
      .sort(Servicios.ordenar)
      .map(s => Servicios.conTotal(s));
  },

  // Indica si un servicio cumple los filtros (vehículo, tipo, categoría, estado, fechas y texto).
  coincide(servicio, f) {
    if (f.vehicleId && Number(servicio.vehicleId) !== Number(f.vehicleId)) return false;
    if (f.type && servicio.type !== f.type) return false;
    if (f.category && servicio.category !== f.category) return false;
    if (f.status && servicio.status !== f.status) return false;
    if (f.desde && servicio.date && servicio.date < f.desde) return false;
    if (f.hasta && servicio.date && servicio.date > f.hasta) return false;
    if (f.texto) {
      const texto = f.texto.toLowerCase();
      const en = [servicio.description, servicio.workshop, servicio.notes].join(' ').toLowerCase();
      if (!en.includes(texto)) return false;
    }
    return true;
  },

  // Ordena por fecha descendente y, ante empate, por fecha de creación.
  ordenar(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1;
  }
};
