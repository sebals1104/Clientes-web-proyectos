// Núcleo de IndexedDB: apertura, stores, índices y transacciones (#48)
//
// Versión base compartida: crea la base con sus cuatro stores e índices y
// expone helpers de transacción y CRUD. Los stores de cada entidad usan estas
// funciones; ninguna vista toca IndexedDB directamente.
// Endurecimiento completo: QuotaExceededError (sugiere respaldo), onblocked y
// versionchange (avisa recargar y cierra conexión para no bloquear).
const DB = {
  nombre: 'vehicle-maintenance',
  version: 2,
  conexion: null,

  // Abre (o crea) la base una sola vez y devuelve la conexión.
  abrir() {
    if (DB.conexion) return Promise.resolve(DB.conexion);
    return new Promise((resolve, reject) => {
      const solicitud = indexedDB.open(DB.nombre, DB.version);

      solicitud.onupgradeneeded = evento => {
        const db = evento.target.result;
        if (!db.objectStoreNames.contains('vehicles')) {
          const store = db.createObjectStore('vehicles', { keyPath: 'id', autoIncrement: true });
          store.createIndex('alias', 'alias');
          store.createIndex('type', 'type');
          store.createIndex('fuelType', 'fuelType');
          store.createIndex('active', 'active');
        }
        if (!db.objectStoreNames.contains('services')) {
          const store = db.createObjectStore('services', { keyPath: 'id', autoIncrement: true });
          store.createIndex('vehicleId', 'vehicleId');
          store.createIndex('date', 'date');
          store.createIndex('type', 'type');
          store.createIndex('category', 'category');
          store.createIndex('status', 'status');
        }
        if (!db.objectStoreNames.contains('parts')) {
          const store = db.createObjectStore('parts', { keyPath: 'id', autoIncrement: true });
          store.createIndex('category', 'category');
          store.createIndex('name', 'name');
        }
        if (!db.objectStoreNames.contains('fuelLogs')) {
          const store = db.createObjectStore('fuelLogs', { keyPath: 'id', autoIncrement: true });
          store.createIndex('vehicleId', 'vehicleId');
          store.createIndex('date', 'date');
          store.createIndex('fullTank', 'fullTank');
        }

        // v2: los repuestos son inventario y los servicios ya no guardan partIds.
        if (evento.oldVersion < 2) {
          const tx = evento.target.transaction;
          if (db.objectStoreNames.contains('parts')) {
            const partes = tx.objectStore('parts');
            if (partes.indexNames.contains('vehicleId')) partes.deleteIndex('vehicleId');
            if (partes.indexNames.contains('date')) partes.deleteIndex('date');
            if (!partes.indexNames.contains('name')) partes.createIndex('name', 'name');
          }
          if (db.objectStoreNames.contains('services')) {
            const servicios = tx.objectStore('services');
            if (servicios.indexNames.contains('partIds')) servicios.deleteIndex('partIds');
          }
        }
      };

      solicitud.onsuccess = () => {
        DB.conexion = solicitud.result;
        // Si otra pestaña pide una versión nueva, cerramos para no bloquearla
        // y emitimos un evento para notificar a la interfaz de usuario.
        DB.conexion.onversionchange = () => {
          DB.conexion.close();
          DB.conexion = null;
          if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
            window.dispatchEvent(new CustomEvent('db:versionchange', {
              detail: { mensaje: 'La base de datos fue actualizada en otra pestaña. Por favor recarga la página.' }
            }));
          }
        };
        DB.conexion.onclose = () => {
          DB.conexion = null;
        };
        // Convierte los datos v1 en v2 antes de exponer la conexión.
        DB.migrar()
          .then(() => resolve(DB.conexion))
          .catch(error => {
            try { DB.conexion.close(); } catch (_) { /* ya cerrada */ }
            DB.conexion = null;
            reject(DB.errorDe(error));
          });
      };

      solicitud.onerror = () => reject(DB.errorDe(solicitud.error));
      solicitud.onblocked = () => reject(new Error('Otra pestaña mantiene abierta una versión anterior de la base de datos. Cierra las otras pestañas o recarga la página.'));
    });
  },

  // Migra los datos v1 a v2 de forma idempotente: repuestos a inventario con
  // stock 0 y partIds de cada servicio a un snapshot en partsUsed.
  async migrar() {
    return DB.enTransaccion(['parts', 'services'], 'readwrite', async stores => {
      const partes = await pedir(stores.parts.getAll());
      const servicios = await pedir(stores.services.getAll());
      const viejos = servicios.filter(s => Array.isArray(s.partIds));
      const partesViejas = partes.filter(p => p.stock === undefined);
      if (viejos.length === 0 && partesViejas.length === 0) return;

      const porId = new Map(partes.map(p => [Number(p.id), p]));
      const ahora = new Date().toISOString();

      for (const servicio of viejos) {
        const usados = (servicio.partIds || []).map(pid => {
          const parte = porId.get(Number(pid));
          if (!parte) return null;
          const cantidad = Math.max(1, Math.floor(Number(parte.quantity) || 1));
          const unitario = Number(parte.unitCost) || 0;
          const total = parte.totalCost != null
            ? Number(parte.totalCost)
            : Math.round((unitario * cantidad + Number.EPSILON) * 100) / 100;
          return {
            partId: Number(pid),
            name: parte.name || '',
            quantity: cantidad,
            unitCost: unitario,
            totalCost: total
          };
        }).filter(Boolean);
        delete servicio.partIds;
        servicio.partsUsed = usados;
        servicio.updatedAt = servicio.updatedAt || ahora;
        await pedir(stores.services.put(servicio));
      }

      for (const parte of partesViejas) {
        const item = {
          id: parte.id,
          name: parte.name || '',
          partNumber: parte.partNumber || '',
          brand: parte.brand || '',
          category: parte.category || '',
          supplier: parte.supplier || '',
          unitCost: Number(parte.unitCost) || 0,
          stock: 0,
          minStock: 0,
          notes: parte.notes || '',
          createdAt: parte.createdAt || ahora,
          updatedAt: ahora
        };
        await pedir(stores.parts.put(item));
      }
    });
  },

  // Convierte un error de IndexedDB en un mensaje claro.
  errorDe(error) {
    if (error && (error.name === 'QuotaExceededError' || error.name === 'QuotaExceeded')) {
      return new Error('No hay espacio de almacenamiento. Exporta un respaldo desde Ajustes y libera espacio.');
    }
    return error instanceof Error ? error : (error && error.message ? new Error(error.message) : new Error('No se pudo acceder a la base de datos.'));
  },

  // Ejecuta `trabajo` dentro de una transacción sobre uno o varios stores.
  // `trabajo` recibe los object stores y puede hacer await; lo que devuelva
  // es el resultado. Si algo falla, la transacción se aborta y se propaga.
  enTransaccion(nombres, modo, trabajo) {
    return DB.abrir().then(db => new Promise((resolve, reject) => {
      const lista = Array.isArray(nombres) ? nombres : [nombres];
      const tx = db.transaction(lista, modo);
      const stores = {};
      lista.forEach(nombre => { stores[nombre] = tx.objectStore(nombre); });

      let resultado;

      tx.oncomplete = () => resolve(resultado);
      tx.onerror = () => reject(DB.errorDe(tx.error));
      tx.onabort = () => reject(DB.errorDe(tx.error));

      // Ejecuta el trabajo; si lanza, se aborta y se rechaza con su error.
      Promise.resolve()
        .then(() => trabajo(stores, tx))
        .then(valor => { resultado = valor; })
        .catch(error => {
          reject(error);
          try { tx.abort(); } catch (_) { /* la transacción ya terminó */ }
        });
    }));
  },

  /* ---------- CRUD de un solo store ---------- */

  // Inserta un objeto y devuelve su id autoincremental.
  agregar(store, objeto) {
    return DB.enTransaccion(store, 'readwrite', stores => pedir(stores[store].add(objeto)));
  },

  // Guarda (inserta o reemplaza) un objeto por su id.
  poner(store, objeto) {
    return DB.enTransaccion(store, 'readwrite', stores => pedir(stores[store].put(objeto)));
  },

  // Devuelve el objeto con ese id, o undefined si no existe.
  obtener(store, id) {
    return DB.enTransaccion(store, 'readonly', stores => pedir(stores[store].get(id)));
  },

  // Devuelve todos los objetos de un store.
  todos(store) {
    return DB.enTransaccion(store, 'readonly', stores => pedir(stores[store].getAll()));
  },

  // Devuelve los objetos cuyo índice coincide con el valor.
  porIndice(store, indice, valor) {
    return DB.enTransaccion(store, 'readonly', stores => pedir(stores[store].index(indice).getAll(valor)));
  },

  // Devuelve la cantidad de registros en un store.
  contar(store) {
    return DB.enTransaccion(store, 'readonly', stores => pedir(stores[store].count()));
  },

  // Elimina todos los registros de un store.
  limpiar(store) {
    return DB.enTransaccion(store, 'readwrite', stores => pedir(stores[store].clear()));
  },

  // Elimina el objeto con ese id.
  eliminar(store, id) {
    return DB.enTransaccion(store, 'readwrite', stores => pedir(stores[store].delete(id)));
  }
};

// Envuelve una petición de IndexedDB en una promesa.
function pedir(peticion) {
  return new Promise((resolve, reject) => {
    peticion.onsuccess = () => resolve(peticion.result);
    peticion.onerror = () => reject(DB.errorDe(peticion.error));
  });
}
