// Formulario de servicio (#65)
//
// Construye el formulario de alta/edición de un servicio con tareas dinámicas
// (nombre, costo y notas), selector de vehículo y tipo, categoría, fecha,
// odómetro, taller, descripción, mano de obra, estado y notas. Devuelve el
// elemento y los métodos leer() y validar().
const FormularioServicio = {
  // Crea el formulario con los campos llenos según `servicio` (o vacíos).
  crear(servicio, vehiculos) {
    const datos = servicio || {};
    const form = document.createElement('form');
    form.className = 'formulario';
    form.noValidate = true;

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

    const aviso = document.createElement('p');
    aviso.className = 'formulario__aviso';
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
    return {
      vehicleId: Number(valor('vehicleId')) || 0,
      type: valor('type') || 'maintenance',
      category: valor('category'),
      date: valor('date'),
      odometer: Math.floor(Number(valor('odometer')) || 0),
      workshop: valor('workshop').trim(),
      description: valor('description').trim(),
      tasks: tareas,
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
      const aviso = form.querySelector('.formulario__aviso');
      if (aviso) aviso.hidden = false;
      valido = false;
    }
    datos.tasks.forEach(tarea => {
      if (tarea.cost < 0) { valido = false; }
    });
    return valido;
  }
};
