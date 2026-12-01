// Formulario de vehículo (#64)
//
// Construye el formulario de alta/edición de un vehículo con validación junto
// a cada campo. La marca y el modelo usan un <datalist> con el catálogo, de
// modo que admiten valores fuera de él. Devuelve el elemento y los métodos
// leer() y validar().
const FormularioVehiculo = {
  // Crea el formulario con los campos llenos según `vehiculo` (o vacíos).
  crear(vehiculo) {
    const datos = vehiculo || {};
    const form = document.createElement('form');
    form.className = 'formulario';
    form.noValidate = true;

    const alias = FormularioVehiculo.campoTexto('alias', 'Alias', datos.alias || '', { max: 40, obligatorio: true });
    const marca = FormularioVehiculo.campoTexto('marca', 'Marca', datos.brand || '', { max: 40, obligatorio: true, lista: 'lista-marcas' });
    const modelo = FormularioVehiculo.campoTexto('modelo', 'Modelo', datos.model || '', { max: 40, obligatorio: true, lista: 'lista-modelos' });
    const anio = FormularioVehiculo.campoSelect('anio', 'Año', Catalogo.anios().map(a => ({ valor: a, etiqueta: String(a) })), datos.year || '');
    const placa = FormularioVehiculo.campoTexto('placa', 'Placa (opcional)', datos.plate || '', { max: 12 });
    const tipo = FormularioVehiculo.campoSelect('tipo', 'Tipo', Enums.tiposVehiculo, datos.type || '');
    const combustible = FormularioVehiculo.campoSelect('combustible', 'Combustible', Enums.combustibles, datos.fuelType || '');
    const odometro = FormularioVehiculo.campoTexto('odometro', 'Odómetro (km)', datos.currentOdometer != null ? String(datos.currentOdometer) : '', { tipo: 'number' });
    const notas = FormularioVehiculo.campoArea('notas', 'Notas', datos.notes || '');

    form.append(
      alias.raiz, marca.raiz, modelo.raiz, anio.raiz, placa.raiz, tipo.raiz, combustible.raiz, odometro.raiz, notas.raiz,
      FormularioVehiculo.datalist('lista-marcas', Catalogo.nombresDeMarca()),
      FormularioVehiculo.datalist('lista-modelos', [])
    );

    // El modelo se sugiere según la marca elegida.
    const campoMarca = marca.control;
    const datalistModelos = form.querySelector('#lista-modelos');
    const actualizarModelos = () => {
      FormularioVehiculo.llenarDatalist(datalistModelos, Catalogo.modelosDe(campoMarca.value));
    };
    campoMarca.addEventListener('input', actualizarModelos);
    actualizarModelos();

    return { raiz: form, campos: { alias, marca, modelo, anio, placa, tipo, combustible, odometro, notas } };
  },

  // Crea un <datalist> con los valores dados.
  datalist(id, valores) {
    const lista = document.createElement('datalist');
    lista.id = id;
    (valores || []).forEach(valor => {
      const opcion = document.createElement('option');
      opcion.value = valor;
      lista.appendChild(opcion);
    });
    return lista;
  },

  // Reemplaza las opciones de un <datalist>.
  llenarDatalist(datalist, valores) {
    datalist.replaceChildren();
    (valores || []).forEach(valor => {
      const opcion = document.createElement('option');
      opcion.value = valor;
      datalist.appendChild(opcion);
    });
  },

  // Crea un campo de texto con etiqueta y mensaje de error.
  campoTexto(nombre, etiqueta, valor, opciones = {}) {
    const raiz = document.createElement('div');
    raiz.className = 'formulario__campo';
    const control = document.createElement('input');
    control.type = opciones.tipo || 'text';
    control.name = nombre;
    control.value = valor;
    if (opciones.lista) control.setAttribute('list', opciones.lista);
    if (opciones.max) control.maxLength = opciones.max;
    FormularioVehiculo.armarCampo(raiz, etiqueta, control);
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
    FormularioVehiculo.armarCampo(raiz, etiqueta, control);
    return { raiz, control };
  },

  // Crea un área de texto con etiqueta.
  campoArea(nombre, etiqueta, valor) {
    const raiz = document.createElement('div');
    raiz.className = 'formulario__campo';
    const control = document.createElement('textarea');
    control.name = nombre;
    control.value = valor;
    control.rows = 3;
    FormularioVehiculo.armarCampo(raiz, etiqueta, control);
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
    control.dataset.error = '';
    control.addEventListener('input', () => FormularioVehiculo.mostrarError(control, null));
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
    return {
      alias: valor('alias').trim(),
      brand: valor('marca').trim(),
      model: valor('modelo').trim(),
      year: Number(valor('anio')) || 0,
      plate: valor('placa').trim().toUpperCase(),
      type: valor('tipo'),
      fuelType: valor('combustible'),
      currentOdometer: Math.floor(Number(valor('odometro')) || 0),
      notes: valor('notas').trim()
    };
  },

  // Valida los campos y muestra el error junto a cada uno; devuelve si es válido.
  validar(form) {
    const datos = FormularioVehiculo.leer(form);
    let valido = true;
    const error = (nombre, mensaje) => {
      if (mensaje) { FormularioVehiculo.mostrarError(form.elements[nombre], mensaje); valido = false; }
    };

    error('alias', datos.alias ? (datos.alias.length > 40 ? 'Máximo 40 caracteres.' : null) : 'El alias es obligatorio.');
    error('marca', datos.brand ? (datos.brand.length > 40 ? 'Máximo 40 caracteres.' : null) : 'La marca es obligatoria.');
    error('modelo', datos.model ? (datos.model.length > 40 ? 'Máximo 40 caracteres.' : null) : 'El modelo es obligatorio.');
    error('anio', datos.year ? (datos.year < 1950 || datos.year > Vehiculos.anioMaximo() ? 'Año entre 1950 y ' + Vehiculos.anioMaximo() + '.' : null) : 'Elige el año.');
    error('placa', datos.plate && !/^[A-Z0-9]{1,12}$/.test(datos.plate) ? 'Hasta 12 caracteres alfanuméricos.' : null);
    error('odometro', datos.currentOdometer < 0 || datos.currentOdometer > 9999999 ? 'Entre 0 y 9.999.999 km.' : null);
    return valido;
  }
};
