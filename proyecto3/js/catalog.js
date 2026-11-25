// Catálogo base de marcas/modelos y enums (#47)
//
// Datos de apoyo para los formularios y filtros. Este archivo SOLO sugiere
// valores: los campos de marca y modelo siguen siendo editables para admitir
// vehículos que no estén en el catálogo (ver `modelosDe`).
//
// Se carga como script clásico (global `Catalogo` y `Enums`), igual que el
// resto de la capa de datos. No usa módulos ni frameworks.
const Catalogo = {
  // Mínimo 8 marcas con al menos 3 modelos cada una.
  marcas: [
    { nombre: 'Toyota',      modelos: ['Corolla', 'Yaris', 'Hilux', 'RAV4', 'Fortuner'] },
    { nombre: 'Chevrolet',   modelos: ['Aveo', 'Cruze', 'Spark', 'Silverado', 'Tahoe'] },
    { nombre: 'Ford',        modelos: ['Fiesta', 'Focus', 'Ranger', 'Explorer', 'F-150'] },
    { nombre: 'Honda',       modelos: ['Civic', 'Accord', 'Fit', 'CR-V'] },
    { nombre: 'Nissan',      modelos: ['Versa', 'Sentra', 'Frontier', 'X-Trail'] },
    { nombre: 'Hyundai',     modelos: ['Accent', 'Elantra', 'Tucson', 'Santa Fe'] },
    { nombre: 'Kia',         modelos: ['Rio', 'Cerato', 'Sportage', 'Sorento'] },
    { nombre: 'Volkswagen',  modelos: ['Gol', 'Polo', 'Jetta', 'Tiguan'] },
    { nombre: 'Mitsubishi',  modelos: ['Lancer', 'L200', 'Montero', 'Outlander'] },
    { nombre: 'Jeep',        modelos: ['Wrangler', 'Compass', 'Cherokee', 'Grand Cherokee'] },
    { nombre: 'Renault',     modelos: ['Logan', 'Sandero', 'Duster', 'Kwid'] },
    { nombre: 'Fiat',        modelos: ['Uno', 'Palio', 'Cronos', 'Ducato'] }
  ],

  // Nombres de marca en orden alfabético (para <select> y datalist).
  nombresDeMarca() {
    return Catalogo.marcas.map(marca => marca.nombre);
  },

  // Modelos sugeridos de una marca; [] si la marca no está en el catálogo.
  // La comparación ignora mayúsculas y acentos para tolerar texto libre.
  modelosDe(marca) {
    const buscada = Catalogo.normalizar(marca);
    if (!buscada) return [];
    const encontrada = Catalogo.marcas.find(
      item => Catalogo.normalizar(item.nombre) === buscada
    );
    return encontrada ? encontrada.modelos.slice() : [];
  },

  // Indica si la marca existe en el catálogo (sin impedir valores nuevos).
  marcaExiste(marca) {
    const buscada = Catalogo.normalizar(marca);
    return Boolean(buscada) && Catalogo.marcas.some(
      item => Catalogo.normalizar(item.nombre) === buscada
    );
  },

  // Años seleccionables, del más nuevo al más viejo (límite de vehicles.js).
  anios(desde = 1950) {
    const hasta = new Date().getFullYear() + 1;
    const lista = [];
    for (let anio = hasta; anio >= desde; anio -= 1) lista.push(anio);
    return lista;
  },

  // Minúsculas, sin acentos y sin espacios sobrantes.
  normalizar(texto) {
    return String(texto || '')
      .trim()
      .toLocaleLowerCase('es')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }
};

// Enums del dominio. `valor` es el token que se guarda en IndexedDB (campos en
// inglés); `etiqueta` es el texto que ve la persona usuaria (interfaz en español).
const Enums = {
  tiposVehiculo: [
    { valor: 'car',        etiqueta: 'Automóvil' },
    { valor: 'suv',        etiqueta: 'Camioneta SUV' },
    { valor: 'pickup',     etiqueta: 'Pickup' },
    { valor: 'van',        etiqueta: 'Van / Familiar' },
    { valor: 'motorcycle', etiqueta: 'Motocicleta' },
    { valor: 'truck',      etiqueta: 'Camión' }
  ],

  combustibles: [
    { valor: 'gasoline', etiqueta: 'Gasolina' },
    { valor: 'diesel',   etiqueta: 'Diésel' },
    { valor: 'hybrid',   etiqueta: 'Híbrido' },
    { valor: 'electric', etiqueta: 'Eléctrico' },
    { valor: 'gas',      etiqueta: 'Gas (GLP / GNV)' }
  ],

  categoriasServicio: [
    { valor: 'maintenance',  etiqueta: 'Mantenimiento' },
    { valor: 'repair',       etiqueta: 'Reparación' },
    { valor: 'brakes',       etiqueta: 'Frenos' },
    { valor: 'suspension',   etiqueta: 'Suspensión' },
    { valor: 'engine',       etiqueta: 'Motor' },
    { valor: 'transmission', etiqueta: 'Transmisión' },
    { valor: 'electrical',   etiqueta: 'Eléctrico' },
    { valor: 'tires',        etiqueta: 'Neumáticos' },
    { valor: 'bodywork',     etiqueta: 'Carrocería' },
    { valor: 'ac',           etiqueta: 'Climatización' },
    { valor: 'other',        etiqueta: 'Otro' }
  ],

  categoriasRepuesto: [
    { valor: 'engine',       etiqueta: 'Motor' },
    { valor: 'brakes',       etiqueta: 'Frenos' },
    { valor: 'suspension',   etiqueta: 'Suspensión' },
    { valor: 'transmission', etiqueta: 'Transmisión' },
    { valor: 'electrical',   etiqueta: 'Eléctrico' },
    { valor: 'filters',      etiqueta: 'Filtros' },
    { valor: 'fluids',       etiqueta: 'Fluidos' },
    { valor: 'tires',        etiqueta: 'Neumáticos' },
    { valor: 'bodywork',     etiqueta: 'Carrocería' },
    { valor: 'lighting',     etiqueta: 'Iluminación' },
    { valor: 'other',        etiqueta: 'Otro' }
  ],

  // Etiqueta legible de un valor; devuelve el propio valor si no se encuentra.
  etiquetaDe(lista, valor) {
    const item = (lista || []).find(opcion => opcion.valor === valor);
    return item ? item.etiqueta : String(valor || '');
  },

  // Solo los tokens, para validaciones y comparaciones.
  valoresDe(lista) {
    return (lista || []).map(opcion => opcion.valor);
  }
};
