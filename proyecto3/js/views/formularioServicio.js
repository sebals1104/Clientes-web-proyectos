// Formulario de servicio (#65)
//
// Construye el formulario de alta/edición de un servicio con tareas dinámicas
// (nombre, costo y notas), selector de vehículo y tipo, categoría, fecha,
// odómetro, taller, descripción, mano de obra, estado y notas. Incluye la
// opción «¿Se usaron repuestos?» con filas para elegir repuestos del inventario
// y sus cantidades. Devuelve el elemento y los métodos leer() y validar().
const FormularioServicio = {
  // Crea el formulario con los campos llenos según `servicio` (o vacíos).
  // `partes` es el inventario y `servicio.partsUsed` los usos previos.
  crear(servicio, vehiculos, partes) {
    const datos = servicio || {};
    const inventario = partes || [];
    const previos = new Map();
    (datos.partsUsed || []).forEach(uso => {
      if (Number.isInteger(Number(uso.partId)) && Number(uso.partId) > 0) {
        previos.set(Number(uso.partId), { ...uso });
      }
    });

    const form = document.createElement('form');
    form.className = 'formulario';
    form.noValidate = true;
    form.__repuestosCtx = { partes: inventario, previos };

    const vehiculo = FormularioServicio.campoSelect('vehicleId', 'Vehículo', vehiculos.map(v => ({ valor: String(v.id), etiqueta: v.alias })), datos.vehicleId || '');
    const tipo = FormularioServicio.campoSelect('type', 'Tipo', [{ valor: 'maintenance', etiqueta: 'Mantenimiento' }, { valor: 'repair', etiqueta: 'Reparación' }], datos.type || 'maintenance');
    const categorias = Enums.categoriasServicio.filter(c => c.valor !== 'maintenance' && c.valor !== 'repair');
    const categoria = FormularioServicio.campoSelect('category', 'Categoría', categorias, datos.category || '');
    const fecha = FormularioServicio.campoTexto('date', 'Fecha y hora', datos.date ? datos.date.slice(0, 16) : '', { tipo: 'datetime-local' });
    const odometro = FormularioServicio.campoTexto('odometer', 'Odómetro (km)', datos.odometer != null ? String(datos.odometer) : '', { tipo: 'number' });
    const taller = FormularioServicio.campoTexto('workshop', 'Taller (opcional)', datos.workshop || '', { max: 80 });
    const descripcion = FormularioServicio.campoArea('description', 'Descripción', datos.description || '');
    const labor = FormularioServicio.campoTexto('laborCost', 'Mano de obra', datos.laborCost != null ? String(datos.laborCost) : '', { tipo: 'number' });
    const estado = FormularioServicio.campoSelect('status', 'Estado', [{ valor: 'completed', etiqueta: 'Completado' }, { valor: 'pending', etiqueta: 'Pendiente' }], datos.status || 'completed');
    const notas = FormularioServicio.campoArea('notes', 'Notas (opcional)', datos.notes || '');

    form.append(vehiculo.raiz, tipo.raiz, categoria.raiz, fecha.raiz, odometro.raiz, taller.raiz, descripcion.raiz, labor.raiz, estado.raiz, notas.raiz);

    // Tareas dinámicas.
    const tareas = document.createElement('fieldset');
    tareas.className = 'formulario__tareas';
    const leyenda = document.createElement('legend');
    leyenda.textContent = 'Tareas realizadas';
    const contenedor = document.createElement('div');
    contenedor.className = 'formulario__tareas-lista';
    const agregar = document.createElement('button');
    agregar.type = 'button';
    agregar.className = 'formulario__tarea-agregar';
    agregar.textContent = 'Agregar tarea';
    tareas.append(leyenda, contenedor, agregar);
    form.appendChild(tareas);

    // Repuestos usados del inventario.
    form.appendChild(FormularioServicio.crearRepuestos(inventario, previos));

    const aviso = document.createElement('p');
    aviso.className = 'formulario__aviso';
    aviso.dataset.aviso = 'tareas';
    aviso.hidden = true;
    aviso.textContent = 'El servicio necesita al menos una tarea o una descripción.';
    form.appendChild(aviso);

    (datos.tasks || []).forEach(tarea => FormularioServicio.agregarTarea(contenedor, tarea));
    if ((datos.tasks || []).length === 0) FormularioServicio.agregarTarea(contenedor);

    agregar.addEventListener('click', () => FormularioServicio.agregarTarea(contenedor));
    contenedor.addEventListener('click', evento => {
      const boton = evento.target.closest('button[data-accion="quitar-tarea"]');
      if (!boton) return;
      const fila = boton.closest('.formulario__tarea');
      if (fila) fila.remove();
    });

    return { raiz: form };
  },

  // Crea el bloque «¿Se usaron repuestos?» con su lista y botón de agregar.
  crearRepuestos(inventario, previos) {
    const bloque = document.createElement('fieldset');
    bloque.className = 'formulario__repuestos';

    const leyenda = document.createElement('legend');
    leyenda.textContent = 'Repuestos usados';

    if (inventario.length === 0 && previos.size === 0) {
      const vacio = document.createElement('p');
      vacio.className = 'formulario__aviso';
      vacio.textContent = 'No hay repuestos en el inventario. Agrégalos desde la sección Repuestos.';
      bloque.append(leyenda, vacio);
      return bloque;
    }

    const check = document.createElement('label');
    check.className = 'formulario__check';
    const casilla = document.createElement('input');
    casilla.type = 'checkbox';
    casilla.name = 'usaRepuestos';
    casilla.checked = previos.size > 0;
    const texto = document.createElement('span');
    texto.textContent = '¿Se usaron repuestos?';
    check.append(casilla, texto);

    const cuerpo = document.createElement('div');
    cuerpo.className = 'formulario__usos';
    cuerpo.dataset.usos = '';
    cuerpo.hidden = !casilla.checked;

    const lista = document.createElement('div');
    lista.className = 'formulario__usos-lista';
    lista.dataset.usosLista = '';

    const agregar = document.createElement('button');
    agregar.type = 'button';
    agregar.className = 'formulario__uso-agregar';
    agregar.textContent = 'Agregar repuesto';

    cuerpo.append(lista, agregar);
    bloque.append(leyenda, check, cuerpo);

    const agregarFila = uso => FormularioServicio.agregarUso(lista, inventario, previos, uso);
    if (previos.size > 0) {
      previos.forEach(uso => agregarFila(uso));
    } else {
      agregarFila(null);
    }

    casilla.addEventListener('change', () => {
      cuerpo.hidden = !casilla.checked;
    });
    agregar.addEventListener('click', () => agregarFila(null));
    lista.addEventListener('click', evento => {
      const boton = evento.target.closest('button[data-accion="quitar-uso"]');
      if (!boton) return;
      const fila = boton.closest('[data-uso]');
      if (fila) fila.remove();
    });

    return bloque;
  },

  // Agrega una fila de repuesto usado: selector, cantidad y quitar.
  agregarUso(contenedor, inventario, previos, uso) {
    const fila = document.createElement('div');
    fila.className = 'formulario__uso';
    fila.dataset.uso = '';

    const select = document.createElement('select');
    select.name = 'uso-repuesto';
    select.className = 'formulario__control';

    const vacia = document.createElement('option');
    vacia.value = '';
    vacia.textContent = 'Elige un repuesto…';
    select.appendChild(vacia);

    const vistos = new Set();
    inventario.forEach(parte => {
      vistos.add(Number(parte.id));
      const op = document.createElement('option');
      op.value = String(parte.id);
      const stock = Number(parte.stock) || 0;
      op.textContent = parte.name + ' — ' + stock + ' en stock — ' + Dinero.formatear(parte.unitCost);
      select.appendChild(op);
    });

    // Un repuesto usado antes y ya eliminado del inventario se muestra igual.
    if (uso && !vistos.has(Number(uso.partId))) {
      const op = document.createElement('option');
      op.value = String(uso.partId);
      op.textContent = (uso.name || 'Repuesto') + ' (ya no está en inventario)';
      select.appendChild(op);
    }
    if (uso) select.value = String(uso.partId);

    const cantidad = document.createElement('input');
    cantidad.type = 'number';
    cantidad.name = 'uso-cantidad';
    cantidad.min = '1';
    cantidad.step = '1';
    cantidad.value = uso ? String(Math.max(1, Number(uso.quantity) || 1)) : '1';
    cantidad.setAttribute('aria-label', 'Cantidad usada');

    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.className = 'formulario__uso-quitar';
    quitar.dataset.accion = 'quitar-uso';
    quitar.setAttribute('aria-label', 'Quitar repuesto');
    quitar.textContent = '✕';

    const error = document.createElement('p');
    error.className = 'formulario__error';
    error.hidden = true;

    fila.append(select, cantidad, quitar, error);
    contenedor.appendChild(fila);
  },

  // Agrega una fila de tarea con nombre, costo, notas y botón de quitar.
  agregarTarea(contenedor, tarea = {}) {
    const fila = document.createElement('div');
    fila.className = 'formulario__tarea';

    const nombre = document.createElement('input');
    nombre.type = 'text';
    nombre.name = 'tarea-nombre';
    nombre.placeholder = 'Tarea (ej. Cambio de aceite)';
    nombre.value = tarea.name || '';

    const costo = document.createElement('input');
    costo.type = 'number';
    costo.name = 'tarea-costo';
    costo.placeholder = 'Costo';
    costo.min = '0';
    costo.step = '0.01';
    costo.value = tarea.cost != null ? String(tarea.cost) : '';

    const notas = document.createElement('input');
    notas.type = 'text';
    notas.name = 'tarea-notas';
    notas.placeholder = 'Notas (opcional)';
    notas.value = tarea.notes || '';

    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.className = 'formulario__tarea-quitar';
    quitar.dataset.accion = 'quitar-tarea';
    quitar.setAttribute('aria-label', 'Quitar tarea');
    quitar.textContent = '✕';

    fila.append(nombre, costo, notas, quitar);
    contenedor.appendChild(fila);
  },

  // Crea un campo de texto con etiqueta y mensaje de error.
  campoTexto(nombre, etiqueta, valor, opciones = {}) {
    const raiz = document.createElement('div');
    raiz.className = 'formulario__campo';
    const control = document.createElement('input');
    control.type = opciones.tipo || 'text';
    control.name = nombre;
    control.value = valor;
    if (opciones.max) control.maxLength = opciones.max;
    FormularioServicio.armarCampo(raiz, etiqueta, control);
    return { raiz, control };
  },

  // Crea un selector con sus opciones.
  campoSelect(nombre, etiqueta, opciones, valor) {
    const raiz = document.createElement('div');
    raiz.className = 'formulario__campo';
    const control = document.createElement('select');
    control.name = nombre;
    const vacia = document.createElement('option');
    vacia.value = '';
    vacia.textContent = '—';
    control.appendChild(vacia);
    opciones.forEach(op => {
      const item = document.createElement('option');
      item.value = op.valor;
      item.textContent = op.etiqueta;
      control.appendChild(item);
    });
    control.value = String(valor || '');
    FormularioServicio.armarCampo(raiz, etiqueta, control);
    return { raiz, control };
  },

  // Crea un área de texto con etiqueta.
  campoArea(nombre, etiqueta, valor) {
    const raiz = document.createElement('div');
    raiz.className = 'formulario__campo';
    const control = document.createElement('textarea');
    control.name = nombre;
    control.value = valor;
    control.rows = 2;
    FormularioServicio.armarCampo(raiz, etiqueta, control);
    return { raiz, control };
  },

  // Agrega etiqueta, control y mensaje de error al contenedor del campo.
  armarCampo(raiz, etiqueta, control) {
    const label = document.createElement('label');
    label.textContent = etiqueta;
    label.appendChild(control);
    const error = document.createElement('p');
    error.className = 'formulario__error';
    error.hidden = true;
    raiz.append(label, error);
    control.addEventListener('input', () => FormularioServicio.mostrarError(control, null));
  },

  // Muestra u oculta el error de un campo.
  mostrarError(control, mensaje) {
    const error = control.closest('.formulario__campo').querySelector('.formulario__error');
    if (error) {
      error.textContent = mensaje || '';
      error.hidden = !mensaje;
    }
    if (mensaje) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  },

  // Muestra u oculta un error dentro de una fila de repuesto usado.
  mostrarErrorFila(fila, mensaje) {
    const error = fila.querySelector('.formulario__error');
    if (error) {
      error.textContent = mensaje || '';
      error.hidden = !mensaje;
    }
    const select = fila.querySelector('select');
    if (select) {
      if (mensaje) select.setAttribute('aria-invalid', 'true');
      else select.removeAttribute('aria-invalid');
    }
  },

  // Lee los valores del formulario y los devuelve normalizados.
  leer(form) {
    const valor = nombre => form.elements[nombre] ? form.elements[nombre].value : '';
    const tareas = [];
    form.querySelectorAll('.formulario__tarea').forEach(fila => {
      const nombre = fila.querySelector('input[name="tarea-nombre"]').value.trim();
      if (nombre === '') return;
      tareas.push({
        name: nombre,
        cost: Number(fila.querySelector('input[name="tarea-costo"]').value) || 0,
        notes: fila.querySelector('input[name="tarea-notas"]').value.trim()
      });
    });

    const usarRepuestos = Boolean(form.elements['usaRepuestos'] && form.elements['usaRepuestos'].checked);
    const repuestos = [];
    if (usarRepuestos) {
      form.querySelectorAll('[data-uso]').forEach(fila => {
        const select = fila.querySelector('select');
        const cantidad = fila.querySelector('input[name="uso-cantidad"]');
        const partId = Number(select && select.value);
        if (!Number.isInteger(partId) || partId <= 0) return;
        repuestos.push({
          partId,
          quantity: Math.max(0, Math.floor(Number(cantidad && cantidad.value) || 0))
        });
      });
    }

    return {
      vehicleId: Number(valor('vehicleId')) || 0,
      type: valor('type') || 'maintenance',
      category: valor('category'),
      date: valor('date'),
      odometer: Math.floor(Number(valor('odometer')) || 0),
      workshop: valor('workshop').trim(),
      description: valor('description').trim(),
      tasks: tareas,
      partsUsed: repuestos,
      laborCost: Number(valor('laborCost')) || 0,
      status: valor('status') || 'completed',
      notes: valor('notes').trim()
    };
  },

  // Valida los campos y muestra el error junto a cada uno.
  validar(form) {
    const datos = FormularioServicio.leer(form);
    let valido = true;
    const error = (nombre, mensaje) => {
      if (mensaje) { FormularioServicio.mostrarError(form.elements[nombre], mensaje); valido = false; }
    };

    error('vehicleId', datos.vehicleId ? null : 'Elige un vehículo.');
    error('date', datos.date ? null : 'La fecha es obligatoria.');
    if (datos.odometer < 0) { FormularioServicio.mostrarError(form.elements['odometer'], 'El odómetro no puede ser negativo.'); valido = false; }
    if (datos.laborCost < 0) { FormularioServicio.mostrarError(form.elements['laborCost'], 'La mano de obra no puede ser negativa.'); valido = false; }
    if (datos.tasks.length === 0 && !datos.description) {
      const aviso = form.querySelector('.formulario__aviso[data-aviso="tareas"]');
      if (aviso) aviso.hidden = false;
      valido = false;
    }
    datos.tasks.forEach(tarea => {
      if (tarea.cost < 0) { valido = false; }
    });

    if (!FormularioServicio.validarRepuestos(form, datos)) valido = false;
    return valido;
  },

  // Valida las filas de repuestos usados contra el inventario disponible.
  validarRepuestos(form, datos) {
    const ctx = form.__repuestosCtx || { partes: [], previos: new Map() };
    const filas = Array.from(form.querySelectorAll('[data-uso]'));
    let valido = true;
    const cantidadPorParte = new Map();

    filas.forEach(fila => {
      FormularioServicio.mostrarErrorFila(fila, null);
      const select = fila.querySelector('select');
      const input = fila.querySelector('input[name="uso-cantidad"]');
      const partId = Number(select && select.value);
      const cantidad = Math.floor(Number(input && input.value) || 0);

      if (!Number.isInteger(partId) || partId <= 0) {
        FormularioServicio.mostrarErrorFila(fila, 'Elige un repuesto.');
        valido = false;
        return;
      }
      if (cantidad < 1) {
        FormularioServicio.mostrarErrorFila(fila, 'La cantidad debe ser al menos 1.');
        valido = false;
        return;
      }
      cantidadPorParte.set(partId, (cantidadPorParte.get(partId) || 0) + cantidad);
    });

    // Comprueba que la suma por repuesto no supere el stock más lo ya usado.
    cantidadPorParte.forEach((cantidad, partId) => {
      const parte = ctx.partes.find(p => Number(p.id) === partId);
      const previo = ctx.previos.get(partId);
      const disponible = (parte ? Number(parte.stock) || 0 : 0) + (previo ? Number(previo.quantity) || 0 : 0);
      if (cantidad <= disponible) return;
      valido = false;
      filas.forEach(fila => {
        const select = fila.querySelector('select');
        if (Number(select && select.value) === partId) {
          FormularioServicio.mostrarErrorFila(fila, 'Solo hay ' + disponible + ' disponible(s).');
        }
      });
    });

    return valido;
  }
};
