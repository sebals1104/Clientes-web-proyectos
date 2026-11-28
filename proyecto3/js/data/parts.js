// Store de repuestos (#51)
//
// CRUD de repuestos sobre IndexedDB, con asociación/desasociación a servicios.
// Un repuesto pertenece como máximo a un servicio y debe ser del mismo vehículo
// (si se creó sin vehículo, al asociarse se le asigna el del servicio).
// Al eliminar un repuesto se retira su ID de los servicios que lo referencien,
// recalculando el costo total del servicio en una sola transacción.
const Repuestos = {
  // Convierte los datos sueltos en un repuesto con tipos correctos.
  normalizar(datos) {
    const d = datos || {};
    const unitCost = Dinero.redondear(Number(d.unitCost) || 0);
    const quantity = Math.max(1, Number(d.quantity) || 1);
    const totalCostCalculado = Dinero.redondear(unitCost * quantity);
    const totalCost = (d.totalCost != null && !isNaN(Number(d.totalCost)) && Number(d.totalCost) >= 0)
      ? Dinero.redondear(Number(d.totalCost))
      : totalCostCalculado;

    return {
      vehicleId: (d.vehicleId != null && d.vehicleId !== '') ? Number(d.vehicleId) : null,
      name: String(d.name || '').trim(),
      partNumber: String(d.partNumber || '').trim(),
      brand: String(d.brand || '').trim(),
      category: String(d.category || '').trim(),
      supplier: String(d.supplier || '').trim(),
      unitCost,
      quantity,
      totalCost,
      date: d.date || new Date().toISOString(),
      notes: String(d.notes || '').trim()
    };
  },

  // Valida los campos obligatorios y sus rangos; lanza un mensaje específico.
  validar(repuesto) {
    if (!repuesto.name || repuesto.name.length > 60) {
      throw new Error('El nombre del repuesto es obligatorio y debe tener hasta 60 caracteres.');
    }
    if (repuesto.partNumber && repuesto.partNumber.length > 40) {
      throw new Error('El número de parte no puede superar los 40 caracteres.');
    }
    if (repuesto.brand && repuesto.brand.length > 40) {
      throw new Error('La marca no puede superar los 40 caracteres.');
    }
    if (repuesto.supplier && repuesto.supplier.length > 60) {
      throw new Error('El proveedor no puede superar los 60 caracteres.');
    }
    if (!Dinero.esImporteValido(repuesto.unitCost)) {
      throw new Error('El costo unitario no puede ser negativo.');
    }
    if (repuesto.quantity <= 0 || !Number.isFinite(repuesto.quantity)) {
      throw new Error('La cantidad debe ser mayor a 0.');
    }
    if (!Dinero.esImporteValido(repuesto.totalCost)) {
      throw new Error('El costo total no puede ser negativo.');
    }
    if (!repuesto.date) {
      throw new Error('La fecha del repuesto es obligatoria.');
    }
    if (repuesto.vehicleId != null && (!Number.isInteger(repuesto.vehicleId) || repuesto.vehicleId <= 0)) {
      throw new Error('El vehículo asignado es inválido.');
    }
  },

  // Crea un repuesto. Opcionalmente lo asocia a un servicio en la misma transacción.
  async crear(datos, serviceId = null) {
    const repuesto = Repuestos.normalizar(datos);
    Repuestos.validar(repuesto);
    const ahora = new Date().toISOString();
    repuesto.createdAt = ahora;
    repuesto.updatedAt = ahora;

    const id = await DB.enTransaccion(['parts', 'services', 'vehicles'], 'readwrite', async stores => {
      let servicio = null;
      if (serviceId != null) {
        servicio = await pedir(stores.services.get(Number(serviceId)));
        if (!servicio) throw new Error('El servicio indicado no existe.');

        if (repuesto.vehicleId == null) {
          repuesto.vehicleId = servicio.vehicleId;
        } else if (Number(repuesto.vehicleId) !== Number(servicio.vehicleId)) {
          throw new Error('El repuesto pertenece a otro vehículo distinto al del servicio.');
        }
      }

      if (repuesto.vehicleId != null) {
        const vehiculo = await pedir(stores.vehicles.get(Number(repuesto.vehicleId)));
        if (!vehiculo) throw new Error('El vehículo asignado al repuesto no existe.');
      }

      const nuevoId = await pedir(stores.parts.add(repuesto));
      repuesto.id = nuevoId;

      if (servicio) {
        const ids = servicio.partIds || [];
        if (!ids.includes(nuevoId)) {
          servicio.partIds = ids.concat(nuevoId);
          servicio.updatedAt = ahora;
          const repuestosAsoc = await Servicios.leerRepuestos(stores, servicio.partIds);
          servicio.totalCost = Servicios.calcularTotal(servicio, repuestosAsoc);
          await pedir(stores.services.put(servicio));
        }
      }

      return nuevoId;
    });

    return Object.assign(repuesto, { id });
  },

  // Guarda los cambios de un repuesto existente y sincroniza el total del servicio asociado.
  async actualizar(id, datos) {
    const actual = await Repuestos.obtener(Number(id));
    if (!actual) throw new Error('El repuesto no existe.');

    const repuesto = Repuestos.normalizar(Object.assign({}, actual, datos));
    Repuestos.validar(repuesto);
    repuesto.id = actual.id;
    repuesto.createdAt = actual.createdAt;
    repuesto.updatedAt = new Date().toISOString();

    await DB.enTransaccion(['parts', 'services', 'vehicles'], 'readwrite', async stores => {
      if (repuesto.vehicleId != null) {
        const vehiculo = await pedir(stores.vehicles.get(Number(repuesto.vehicleId)));
        if (!vehiculo) throw new Error('El vehículo asignado al repuesto no existe.');
      }

      // Si estaba asociado a un servicio y cambia de vehículo, verificar compatibilidad
      const todosServicios = await pedir(stores.services.getAll());
      const servicioAsociado = todosServicios.find(s => (s.partIds || []).includes(actual.id));
      if (servicioAsociado && repuesto.vehicleId != null && Number(repuesto.vehicleId) !== Number(servicioAsociado.vehicleId)) {
        throw new Error('No puedes cambiar el vehículo de un repuesto asociado a un servicio. Desasócialo primero.');
      }

      await pedir(stores.parts.put(repuesto));

      if (servicioAsociado) {
        const repuestosAsoc = await Servicios.leerRepuestos(stores, servicioAsociado.partIds);
        servicioAsociado.totalCost = Servicios.calcularTotal(servicioAsociado, repuestosAsoc);
        servicioAsociado.updatedAt = new Date().toISOString();
        await pedir(stores.services.put(servicioAsociado));
      }
    });

    return repuesto;
  },

  // Elimina un repuesto y lo retira de cualquier servicio que lo referencie.
  async eliminar(id) {
    return DB.enTransaccion(['parts', 'services'], 'readwrite', async stores => {
      const repuesto = await pedir(stores.parts.get(Number(id)));
      if (!repuesto) throw new Error('El repuesto no existe.');

      const servicios = await pedir(stores.services.getAll());
      for (const s of servicios) {
        if ((s.partIds || []).includes(Number(id))) {
          s.partIds = s.partIds.filter(pid => Number(pid) !== Number(id));
          s.updatedAt = new Date().toISOString();
          const repuestosRestantes = await Servicios.leerRepuestos(stores, s.partIds);
          s.totalCost = Servicios.calcularTotal(s, repuestosRestantes);
          await pedir(stores.services.put(s));
        }
      }

      await pedir(stores.parts.delete(Number(id)));
      return repuesto;
    });
  },

  // Asocia un repuesto a un servicio (usando las reglas de unicidad y vehículo).
  async asociarAServicio(partId, serviceId) {
    return Servicios.asociarRepuesto(serviceId, partId);
  },

  // Desasocia un repuesto de un servicio especificado o del servicio que lo tenga.
  async desasociarDeServicio(serviceId, partId) {
    return Servicios.desasociarRepuesto(serviceId, partId);
  },

  // Desasocia un repuesto del servicio que lo tenga asociado actualmente.
  async desasociar(partId) {
    const servicio = await Repuestos.servicioDe(Number(partId));
    if (!servicio) return null;
    return Servicios.desasociarRepuesto(servicio.id, Number(partId));
  },

  // Devuelve el repuesto por id o null si no existe.
  async obtener(id) {
    const repuesto = await DB.obtener('parts', Number(id));
    return repuesto || null;
  },

  // Devuelve el servicio al que está asociado el repuesto, o null si está pendiente.
  async servicioDe(partId) {
    const todos = await DB.todos('services');
    const encontrado = todos.find(s => (s.partIds || []).includes(Number(partId)));
    return encontrado || null;
  },

  // Devuelve los repuestos que coinciden con los filtros aplicados.
  async listar(filtros = {}) {
    const [todos, servicios] = await Promise.all([
      DB.todos('parts'),
      DB.todos('services')
    ]);

    const servicioPorParte = new Map();
    servicios.forEach(s => {
      (s.partIds || []).forEach(pid => servicioPorParte.set(Number(pid), s));
    });

    return todos
      .filter(p => Repuestos.coincide(p, filtros, servicioPorParte.get(p.id)))
      .sort(Repuestos.ordenar)
      .map(p => {
        const s = servicioPorParte.get(p.id);
        return Object.assign({}, p, {
          serviceId: s ? s.id : null,
          serviceDescription: s ? (s.description || s.category) : null,
          status: s ? 'associated' : 'pending'
        });
      });
  },

  // Evalúa si un repuesto cumple los criterios de filtrado y búsqueda.
  coincide(repuesto, f, servicioAsociado) {
    if (f.vehicleId && Number(repuesto.vehicleId) !== Number(f.vehicleId)) return false;
    if (f.category && repuesto.category !== f.category) return false;
    if (f.desde && repuesto.date && repuesto.date < f.desde) return false;
    if (f.hasta && repuesto.date && repuesto.date > f.hasta) return false;

    // Filtro por estado: 'pending' / 'pendiente' vs 'associated' / 'asociado'
    if (f.status || f.estado) {
      const estado = String(f.status || f.estado).toLowerCase();
      const estaAsociado = Boolean(servicioAsociado);
      if ((estado === 'pending' || estado === 'pendiente') && estaAsociado) return false;
      if ((estado === 'associated' || estado === 'asociado') && !estaAsociado) return false;
    }

    if (f.texto) {
      const q = f.texto.toLowerCase().trim();
      const campos = [
        repuesto.name,
        repuesto.brand,
        repuesto.partNumber,
        repuesto.supplier,
        repuesto.notes
      ].join(' ').toLowerCase();
      if (!campos.includes(q)) return false;
    }

    return true;
  },

  // Ordena por fecha descendente y, ante empate, por ID descendente.
  ordenar(a, b) {
    if (a.date !== b.date) return (a.date < b.date) ? 1 : -1;
    return (b.id || 0) - (a.id || 0);
  }
};
