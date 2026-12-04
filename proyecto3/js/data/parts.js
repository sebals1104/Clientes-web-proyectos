// Store de repuestos como inventario (#51)
//
// CRUD de ítems de inventario sobre IndexedDB. Un repuesto es global: tiene
// stock y costo unitario, y no pertenece a un vehículo ni a un servicio. Los
// servicios guardan sus propios snapshots de uso (partsUsed) y descuentan el
// stock; este store expone el ajuste de stock dentro de una transacción.
const Repuestos = {
  // Convierte los datos sueltos en un ítem de inventario con tipos correctos.
  normalizar(datos) {
    const d = datos || {};
    return {
      name: String(d.name || '').trim(),
      partNumber: String(d.partNumber || '').trim(),
      brand: String(d.brand || '').trim(),
      category: String(d.category || '').trim(),
      supplier: String(d.supplier || '').trim(),
      unitCost: Dinero.redondear(Number(d.unitCost) || 0),
      stock: Math.max(0, Math.floor(Number(d.stock) || 0)),
      minStock: Math.max(0, Math.floor(Number(d.minStock) || 0)),
      notes: String(d.notes || '').trim(),
      ...(d.createdAt ? { createdAt: d.createdAt } : {}),
      ...(d.updatedAt ? { updatedAt: d.updatedAt } : {})
    };
  },

  // Valida los campos y rangos; lanza un mensaje específico.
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
    if (!Number.isInteger(repuesto.stock) || repuesto.stock < 0) {
      throw new Error('El stock debe ser un número entero mayor o igual a 0.');
    }
    if (!Number.isInteger(repuesto.minStock) || repuesto.minStock < 0) {
      throw new Error('El stock mínimo debe ser un número entero mayor o igual a 0.');
    }
  },

  // Crea un ítem de inventario y devuelve el objeto con su id.
  async crear(datos) {
    const repuesto = Repuestos.normalizar(datos);
    Repuestos.validar(repuesto);
    const ahora = new Date().toISOString();
    repuesto.createdAt = repuesto.createdAt || ahora;
    repuesto.updatedAt = ahora;
    const id = await DB.agregar('parts', repuesto);
    return Object.assign(repuesto, { id });
  },

  // Guarda los cambios de un ítem existente; el id y la creación se conservan.
  async actualizar(id, datos) {
    const actual = await Repuestos.obtener(Number(id));
    if (!actual) throw new Error('El repuesto no existe.');
    const repuesto = Repuestos.normalizar(Object.assign({}, actual, datos));
    Repuestos.validar(repuesto);
    repuesto.id = actual.id;
    repuesto.createdAt = actual.createdAt;
    repuesto.updatedAt = new Date().toISOString();
    await DB.poner('parts', repuesto);
    return repuesto;
  },

  // Elimina un ítem del inventario; los servicios conservan su snapshot.
  async eliminar(id) {
    const repuesto = await Repuestos.obtener(Number(id));
    if (!repuesto) throw new Error('El repuesto no existe.');
    await DB.eliminar('parts', Number(id));
    return repuesto;
  },

  // Repone stock de un ítem, opcionalmente con un nuevo costo unitario.
  async reponer(id, cambio = {}) {
    const actual = await Repuestos.obtener(Number(id));
    if (!actual) throw new Error('El repuesto no existe.');
    const cantidad = Math.floor(Number(cambio.quantity) || 0);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      throw new Error('La cantidad a reponer debe ser al menos 1.');
    }
    const datos = { stock: (Number(actual.stock) || 0) + cantidad };
    if (cambio.unitCost != null) {
      const costo = Number(cambio.unitCost);
      if (!Dinero.esImporteValido(costo)) throw new Error('El costo unitario no puede ser negativo.');
      datos.unitCost = costo;
    }
    return Repuestos.actualizar(id, datos);
  },

  // Devuelve el ítem por id o null si no existe.
  async obtener(id) {
    const repuesto = await DB.obtener('parts', Number(id));
    return repuesto || null;
  },

  // Ajusta el stock dentro de una transacción: `cambio` negativo descuenta.
  // Devuelve el ítem actualizado, o null si se intenta reponer un ítem borrado.
  async ajustarStockTx(stores, partId, cambio) {
    const repuesto = await pedir(stores.parts.get(Number(partId)));
    if (!repuesto) {
      if (cambio < 0) throw new Error('El repuesto ya no está en el inventario.');
      return null;
    }
    const nuevo = (Number(repuesto.stock) || 0) + Number(cambio);
    if (nuevo < 0) throw new Error('No hay stock suficiente de «' + repuesto.name + '».');
    repuesto.stock = nuevo;
    repuesto.updatedAt = new Date().toISOString();
    await pedir(stores.parts.put(repuesto));
    return repuesto;
  },

  // Devuelve los ítems que cumplen los filtros, ordenados por nombre.
  async listar(filtros = {}) {
    const todos = await DB.todos('parts');
    return todos
      .filter(r => Repuestos.coincide(r, filtros))
      .sort(Repuestos.ordenar);
  },

  // Evalúa si un ítem cumple los filtros de categoría, proveedor, stock y texto.
  coincide(repuesto, f) {
    if (f.category && repuesto.category !== f.category) return false;
    if (f.supplier && repuesto.supplier !== f.supplier) return false;

    if (f.stockEstado) {
      const stock = Number(repuesto.stock) || 0;
      const minimo = Number(repuesto.minStock) || 0;
      if (f.stockEstado === 'sin' && stock > 0) return false;
      if (f.stockEstado === 'bajo' && !(stock > 0 && minimo > 0 && stock <= minimo)) return false;
      if (f.stockEstado === 'con' && stock <= 0) return false;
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

  // Ordena por nombre y, ante empate, por id.
  ordenar(a, b) {
    const compara = String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' });
    if (compara !== 0) return compara;
    return (a.id || 0) - (b.id || 0);
  },

  // Valor del inventario de un ítem: stock por costo unitario.
  valorDe(repuesto) {
    return Dinero.redondear((Number(repuesto.stock) || 0) * (Number(repuesto.unitCost) || 0));
  },

  // Devuelve los servicios que usaron este repuesto, con sus snapshots.
  async serviciosQueUsan(partId) {
    const servicios = await DB.todos('services');
    return servicios
      .filter(s => (s.partsUsed || []).some(u => Number(u.partId) === Number(partId)))
      .sort((a, b) => (String(a.date) < String(b.date) ? 1 : -1));
  }
};
