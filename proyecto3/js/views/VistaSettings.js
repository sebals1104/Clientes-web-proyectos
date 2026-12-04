// Vista de Ajustes (#70)
//
// Preferencias, respaldo, persistencia y datos de ejemplo. Las entidades viven
// en IndexedDB; LocalStorage solo guarda preferencias mediante Prefs.
class VistaSettings {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;
    this.preferencias = {};
    this.vehiculos = [];
    this.respaldoPendiente = null;
    this.raiz = null;
    this.elementos = {};
    this.componentes = {};
    this.oyentes = [];
    this.token = 0;
    this.quitarSuscripcionInstalacion = null;
    this.destruido = false;
  }

  // Crea el esqueleto, monta diálogos y carga preferencias, vehículos y uso.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-ajustes';
    raiz.setAttribute('aria-labelledby', 'ajustes-titulo');
    this.raiz = raiz;
    this.contenedor.appendChild(raiz);
    this.preferencias = Prefs.leer();
    this.crearEstructura();
    this.configurarInstalacion();
    this.crearDialogos();
    this.componentes.toast = new Toast(this.contenedor, {});
    this.componentes.toast.crear();
    this.configurarEventos();
    this.aplicarTema(this.preferencias.theme);
    this.render();
    this.cargar();
    return raiz;
  }

  // Sincroniza preferencias, vehículos y uso sin reconstruir controles ni eventos.
  render() {
    if (!this.raiz) return;
    this.renderPreferencias();
    this.renderVehiculos();
    this.renderUso();
  }

  // Registra cambios de preferencias, archivo, confirmaciones y persistencia.
  configurarEventos() {
    this.escuchar(this.elementos.formulario, 'change', evento => this.alCambiarPreferencia(evento));
    this.escuchar(this.elementos.exportar, 'click', () => this.exportar());
    this.escuchar(this.elementos.archivo, 'change', evento => this.alElegirArchivo(evento));
    this.escuchar(this.elementos.pedirPersistencia, 'click', () => this.solicitarPersistencia());
    this.escuchar(this.raiz, 'click', evento => {
      const ejemplo = evento.target.closest('button[data-accion="datos-ejemplo"]');
      if (ejemplo) this.abrirDatosEjemplo(ejemplo);
      const instalar = evento.target.closest('button[data-accion="instalar-app"]');
      if (instalar === this.elementos.instalarApp) this.instalarApp();
      const borrar = evento.target.closest('button[data-accion="borrar-todo"]');
      if (borrar === this.elementos.borrarTodo) this.abrirBorrado(borrar);
    });
    this.escuchar(this.elementos.estado, 'reintentar', () => this.cargar());
    this.escuchar(this.elementos.campoBorrado, 'input', () => this.validarFraseBorrado());
  }

  // Suscribe la sección Aplicación a los cambios del estado de instalación.
  configurarInstalacion() {
    if (typeof Instalacion !== 'object') { this.renderAplicacion(); return; }
    Instalacion.iniciar();
    this.quitarSuscripcionInstalacion = Instalacion.alCambiar(() => this.renderAplicacion());
    this.renderAplicacion();
  }

  // Pinta el botón y la ayuda según si la app se puede instalar o ya está puesta.
  renderAplicacion() {
    const boton = this.elementos.instalarApp;
    const estadoTexto = this.elementos.estadoInstalacion;
    if (!boton || !estadoTexto) return;
    const estado = typeof Instalacion === 'object'
      ? Instalacion.estado()
      : { disponible: false, instalada: false, plataforma: 'escritorio', contextoSeguro: false };
    if (estado.instalada) {
      boton.disabled = true;
      estadoTexto.textContent = 'En Marcha ya está instalada en este dispositivo.';
      return;
    }
    if (!estado.contextoSeguro) {
      boton.disabled = true;
      estadoTexto.textContent = 'El navegador solo permite instalar la app desde una dirección HTTPS. Abre la versión publicada para instalarla en el teléfono.';
      return;
    }
    boton.disabled = false;
    if (estado.disponible) {
      estadoTexto.textContent = 'El navegador permite instalar En Marcha ahora mismo.';
      return;
    }
    estadoTexto.textContent = estado.plataforma === 'ios'
      ? 'En iPhone o iPad: toca Compartir y elige «Agregar a pantalla de inicio».'
      : 'Abre el menú del navegador y elige «Instalar aplicación» o «Agregar a pantalla de inicio».';
  }

  // Pide la instalación nativa o explica cómo instalarla si no está disponible.
  async instalarApp() {
    if (typeof Instalacion !== 'object') return;
    if (Instalacion.instalada()) {
      this.componentes.toast.mostrar('En Marcha ya está instalada.', 'info');
      return;
    }
    if (!Instalacion.disponible()) {
      this.componentes.toast.mostrar(this.elementos.estadoInstalacion.textContent || 'Instalación no disponible.', 'aviso');
      return;
    }
    const resultado = await Instalacion.solicitar();
    if (this.destruido) return;
    if (resultado === 'accepted') this.componentes.toast.mostrar('Instalando En Marcha…', 'exito');
    else if (resultado === 'dismissed') this.componentes.toast.mostrar('Instalación cancelada.', 'aviso');
    else if (resultado === 'error') this.componentes.toast.mostrar('No se pudo abrir la instalación.', 'error');
    this.renderAplicacion();
  }

  // Carga vehículos y, en paralelo, el estado de almacenamiento.
  async cargar() {
    const token = ++this.token;
    this.elementos.estado.replaceChildren();
    const carga = new LoadingState(this.elementos.estado, { texto: 'Cargando ajustes…' });
    carga.crear();
    try {
      const [vehiculosResultado, usoResultado, persistenciaResultado] = await Promise.allSettled([
        Vehiculos.listar(), Respaldo.estimarUso(), VistaSettings.persistenciaActual()
      ]);
      if (this.destruido || token !== this.token) return;
      if (vehiculosResultado.status === 'rejected') throw vehiculosResultado.reason;
      this.vehiculos = vehiculosResultado.value.filter(v => v.active !== false);
      this.preferencias = Prefs.leer();
      this.limpiarVehiculoPorDefecto();
      this.elementos.estado.replaceChildren();
      this.uso = usoResultado.status === 'fulfilled' ? usoResultado.value : null;
      this.usoDisponible = usoResultado.status === 'fulfilled';
      this.persistente = persistenciaResultado.status === 'fulfilled' ? persistenciaResultado.value : null;
      this.render();
    } catch (error) {
      if (this.destruido || token !== this.token) return;
      this.elementos.estado.replaceChildren();
      const estado = new ErrorState(this.elementos.estado, { mensaje: error.message || 'No se pudieron cargar los ajustes.' });
      estado.crear();
    }
  }

  // Actualiza una preferencia, persiste con Prefs y emite un evento burbujeante.
  alCambiarPreferencia(evento) {
    const control = evento.target;
    const nombre = control && control.name;
    if (!nombre || !VistaSettings.PREFERENCIAS.includes(nombre)) return;
    let valor = control.value;
    if (nombre === 'theme') valor = valor === 'dark' ? 'dark' : 'light';
    if (nombre === 'distanceUnit') valor = valor === 'mi' ? 'mi' : 'km';
    if (nombre === 'currency') valor = valor.trim().toUpperCase();
    if (nombre === 'defaultVehicleId') valor = valor === '' ? null : Number(valor);
    const cambios = {}; cambios[nombre] = valor;
    try {
      this.preferencias = Prefs.actualizar(cambios);
      this.renderPreferencias();
      this.renderVehiculos();
      this.aplicarTema(this.preferencias.theme);
      this.raiz.dispatchEvent(new CustomEvent('ajustes:cambio', {
        bubbles: true, detail: { clave: nombre, valor, preferencias: Object.assign({}, this.preferencias) }
      }));
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo guardar la preferencia.', 'error');
      this.renderPreferencias();
    }
  }

  // Aplica claro/oscuro sin alterar el CSS propio de otros componentes.
  aplicarTema(tema) {
    document.documentElement.setAttribute('data-tema', tema === 'dark' ? 'oscuro' : 'claro');
  }

  // Sincroniza controles con Prefs, sin convertir históricos.
  renderPreferencias() {
    const p = this.preferencias || Prefs.leer();
    const valores = {
      theme: p.theme || 'light', distanceUnit: p.distanceUnit || 'km', currency: p.currency || 'USD',
      dateFormat: p.dateFormat || 'dd/MM/yyyy', defaultVehicleId: p.defaultVehicleId == null ? '' : String(p.defaultVehicleId)
    };
    Object.keys(valores).forEach(nombre => {
      const control = this.elementos[nombre];
      if (control && control.value !== valores[nombre]) control.value = valores[nombre];
    });
  }

  // Llena vehículos activos del selector de vehículo por defecto.
  renderVehiculos() {
    const select = this.elementos.defaultVehicleId;
    if (!select) return;
    const elegido = this.preferencias.defaultVehicleId == null ? '' : String(this.preferencias.defaultVehicleId);
    select.replaceChildren();
    const todos = document.createElement('option'); todos.value = ''; todos.textContent = 'Ninguno';
    select.appendChild(todos);
    this.vehiculos.forEach(v => {
      const opcion = document.createElement('option'); opcion.value = String(v.id); opcion.textContent = v.alias;
      select.appendChild(opcion);
    });
    select.value = elegido;
  }

  // Descarta un vehículo por defecto inexistente o archivado.
  limpiarVehiculoPorDefecto() {
    const id = this.preferencias.defaultVehicleId;
    if (id == null || this.vehiculos.some(v => Number(v.id) === Number(id))) return;
    this.preferencias = Prefs.actualizar({ defaultVehicleId: null });
  }

  // Exporta un respaldo JSON descargable; ningún dato se inserta como HTML.
  async exportar() {
    let url = null;
    try {
      const respaldo = await Respaldo.exportar();
      if (this.destruido) return;
      const blob = new Blob([JSON.stringify(respaldo, null, 2)], { type: 'application/json' });
      url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.hidden = true; enlace.href = url; enlace.download = VistaSettings.nombreArchivo(respaldo.exportedAt);
      document.body.appendChild(enlace); enlace.click(); enlace.remove();
      this.componentes.toast.mostrar('Respaldo exportado.', 'exito');
    } catch (error) {
      if (!this.destruido) this.componentes.toast.mostrar(error.message || 'No se pudo exportar el respaldo.', 'error');
    } finally { if (url) URL.revokeObjectURL(url); }
  }

  // Lee y valida JSON antes de mostrar resumen y pedir confirmación.
  async alElegirArchivo(evento) {
    const disparador = evento.target;
    const archivo = disparador.files && disparador.files[0];
    this.respaldoPendiente = null; this.elementos.resumenArchivo.textContent = '';
    if (!archivo) return;
    try {
      const texto = await archivo.text();
      if (this.destruido) return;
      const respaldo = JSON.parse(texto);
      const resumen = Respaldo.validar(respaldo);
      this.respaldoPendiente = respaldo;
      const total = resumen.vehicles + resumen.services + resumen.parts + resumen.fuelLogs;
      const textoResumen = 'Respaldo válido: ' + total + ' registros (' + resumen.vehicles + ' vehículos, ' + resumen.services +
        ' servicios, ' + resumen.parts + ' repuestos, ' + resumen.fuelLogs + ' cargas).';
      this.elementos.resumenArchivo.textContent = textoResumen;
      this.elementos.resumenImportacion.textContent = textoResumen;
      this.elementos.aplicarPreferencias.checked = false;
      this.componentes.dialogoImportar.abrir(disparador);
    } catch (error) {
      this.respaldoPendiente = null;
      this.elementos.resumenArchivo.textContent = 'Archivo inválido; no se ha modificado nada.';
      if (!this.destruido) this.componentes.toast.mostrar(error.message || 'No se pudo leer el respaldo.', 'error');
    }
  }

  // Confirma e importa un respaldo previamente validado.
  async importar() {
    const respaldo = this.respaldoPendiente;
    if (!respaldo) return;
    const aplicarPreferencias = this.elementos.aplicarPreferencias.checked;
    try {
      const resumen = await Respaldo.importar(respaldo, { aplicarPreferencias });
      if (this.destruido) return;
      this.respaldoPendiente = null; this.elementos.archivo.value = '';
      this.preferencias = Prefs.leer(); this.aplicarTema(this.preferencias.theme);
      await this.cargarVehiculos(); this.limpiarVehiculoPorDefecto();
      this.render(); await this.actualizarUso();
      this.elementos.resumenArchivo.textContent = 'Respaldo importado correctamente.';
      this.componentes.toast.mostrar('Respaldo importado: ' + (resumen.vehicles + resumen.services + resumen.parts + resumen.fuelLogs) + ' registros.', 'exito');
    } catch (error) {
      if (!this.destruido) this.componentes.toast.mostrar(error.message || 'No se pudo importar el respaldo.', 'error');
    }
  }

  // Abre la confirmación de datos de ejemplo.
  abrirDatosEjemplo(disparador) { this.componentes.dialogoEjemplo.abrir(disparador); }

  // Carga un respaldo ficticio válido de forma atómica, sin tocar preferencias.
  async cargarDatosEjemplo() {
    try {
      await Respaldo.importar(VistaSettings.datosEjemplo(), { aplicarPreferencias: false });
      if (this.destruido) return;
      this.preferencias = Prefs.leer(); await this.cargarVehiculos(); this.limpiarVehiculoPorDefecto();
      this.render(); this.aplicarTema(this.preferencias.theme); await this.actualizarUso();
      this.componentes.toast.mostrar('Datos de ejemplo cargados.', 'exito');
    } catch (error) {
      if (!this.destruido) this.componentes.toast.mostrar(error.message || 'No se pudieron cargar los datos de ejemplo.', 'error');
    }
  }

  // Carga vehículos activos sin borrar preferencias ni tocar otros componentes.
  async cargarVehiculos() {
    const vehiculos = await Vehiculos.listar();
    if (!this.destruido) this.vehiculos = vehiculos.filter(v => v.active !== false);
  }

  // Solicita navigator.storage.persist y actualiza el estado visible.
  async solicitarPersistencia() {
    try {
      const concedida = await Respaldo.solicitarPersistencia();
      if (this.destruido) return;
      await this.actualizarUso();
      this.componentes.toast.mostrar(concedida ? 'Almacenamiento persistente concedido.' : 'El navegador no concedió persistencia.', concedida ? 'exito' : 'aviso');
    } catch (error) {
      if (!this.destruido) this.componentes.toast.mostrar(error.message || 'No se pudo solicitar persistencia.', 'error');
    }
  }

  // Recalcula navigator.storage.estimate y navigator.storage.persisted.
  async actualizarUso() {
    try {
      const [usoResultado, persistenciaResultado] = await Promise.allSettled([Respaldo.estimarUso(), VistaSettings.persistenciaActual()]);
      if (this.destruido) return;
      this.uso = usoResultado.status === 'fulfilled' ? usoResultado.value : null;
      this.usoDisponible = usoResultado.status === 'fulfilled';
      this.persistente = persistenciaResultado.status === 'fulfilled' ? persistenciaResultado.value : null;
      this.renderUso();
    } catch (_) {
      if (!this.destruido) { this.usoDisponible = false; this.persistente = null; this.renderUso(); }
    }
  }

  // Pinta uso, cuota y persistencia con Intl y sin inventar datos.
  renderUso() {
    if (!this.elementos.almacenamiento) return;
    const uso = this.uso;
    const disponible = this.usoDisponible && uso && Number.isFinite(uso.usage) && Number.isFinite(uso.quota);
    let usoTexto = disponible ? VistaSettings.formatearBytes(uso.usage) : 'No disponible';
    if (disponible && Number(uso.quota) > 0) {
      const porcentaje = new Intl.NumberFormat('es', { style: 'percent', maximumFractionDigits: 1 }).format(Number(uso.usage) / Number(uso.quota));
      usoTexto += ' (' + porcentaje + ')';
    }
    const cuotaTexto = disponible ? VistaSettings.formatearBytes(uso.quota) : 'No disponible';
    const persistenciaTexto = this.persistente === true ? 'Persistente' : this.persistente === false ? 'No persistente' : 'No disponible';
    this.elementos.almacenamiento.textContent = 'Uso estimado: ' + usoTexto + ' · Cuota disponible: ' + cuotaTexto + ' · ' + persistenciaTexto;
  }

  // Abre confirmación por texto para borrar todo.
  abrirBorrado(disparador) {
    this.elementos.campoBorrado.value = ''; this.elementos.errorBorrado.textContent = ''; this.elementos.errorBorrado.hidden = true;
    this.validarFraseBorrado(); this.componentes.dialogoBorrar.abrir(disparador);
  }

  // Requiere coincidencia exacta con la frase visible, sin borrar prematuramente.
  validarFraseBorrado() {
    const valido = this.elementos.campoBorrado.value.trim() === VistaSettings.FRASE_BORRAR;
    if (valido) { this.elementos.errorBorrado.hidden = true; this.elementos.errorBorrado.textContent = ''; }
    return valido;
  }

  // Borra datos y preferencias solo tras confirmación y texto exacto.
  async borrarTodo(evento) {
    if (!this.validarFraseBorrado()) {
      this.elementos.errorBorrado.textContent = 'Escribe BORRAR TODO para confirmar.'; this.elementos.errorBorrado.hidden = false;
      if (evento) evento.preventDefault();
      if (!this.destruido) this.componentes.toast.mostrar('No se borró nada: escribe BORRAR TODO.', 'error');
      return;
    }
    try {
      await Respaldo.borrarTodo(); if (this.destruido) return;
      this.preferencias = Prefs.leer(); this.vehiculos = []; this.respaldoPendiente = null;
      this.elementos.archivo.value = ''; this.elementos.resumenArchivo.textContent = '';
      this.render(); this.aplicarTema(this.preferencias.theme); await this.actualizarUso();
      this.componentes.toast.mostrar('Todos los datos y preferencias fueron borrados.', 'exito');
    } catch (error) {
      if (!this.destruido) this.componentes.toast.mostrar(error.message || 'No se pudieron borrar los datos.', 'error');
    }
  }

  // Devuelve la URL pública de la app para el QR, sin hash ni archivo final.
  static urlAplicacion() {
    if (typeof location === 'undefined') return '';
    try { return new URL('.', location.href).href; }
    catch (_) { return String(location.origin || ''); }
  }

  // Consulta navigator.storage.persisted cuando existe.
  static async persistenciaActual() {
    if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.persisted !== 'function') return null;
    try { return await navigator.storage.persisted(); } catch (_) { return null; }
  }

  // Crea un respaldo ficticio completo, nuevo en cada llamada. Las fechas son
  // del mes actual para que el ejemplo se vea en el período por defecto.
  static datosEjemplo() {
    const ahora = new Date().toISOString();
    const local = fecha => {
      const p = n => String(n).padStart(2, '0');
      return fecha.getFullYear() + '-' + p(fecha.getMonth() + 1) + '-' + p(fecha.getDate()) + 'T' + p(fecha.getHours()) + ':' + p(fecha.getMinutes());
    };
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1, 8, 0);
    return {
      schemaVersion: 2, app: 'vehicle-maintenance', exportedAt: ahora, preferences: {},
      data: {
        vehicles: [{ id: 1, alias: 'Vehículo ejemplo', brand: 'Ejemplo', model: 'Demo', year: 2024, plate: 'EJEMPLO1', type: 'car', fuelType: 'gasoline', currentOdometer: 12000, image: '', notes: 'Datos ficticios', registrationDate: '2026-01-01T00:00:00.000Z', active: true, createdAt: ahora, updatedAt: ahora }],
        services: [{ id: 1, vehicleId: 1, type: 'maintenance', category: 'engine', date: local(inicioMes), odometer: 10000, workshop: 'Taller ejemplo', description: 'Mantenimiento ejemplo', tasks: [{ name: 'Cambio de aceite', cost: 45, notes: '' }], partsUsed: [{ partId: 1, name: 'Filtro ejemplo', quantity: 1, unitCost: 25, totalCost: 25 }], laborCost: 30, status: 'completed', completedAt: ahora, notes: '', totalCost: 100, createdAt: ahora, updatedAt: ahora }],
        parts: [{ id: 1, name: 'Filtro ejemplo', partNumber: 'EJ-1', brand: '', category: 'filters', supplier: '', unitCost: 25, stock: 3, minStock: 1, notes: '', createdAt: ahora, updatedAt: ahora }],
        fuelLogs: [{ id: 1, vehicleId: 1, date: local(hoy), odometer: 11000, liters: 30, unitPrice: 1.3333, totalCost: 40, fullTank: true, gasStation: 'Gasolinera ejemplo', fuelType: 'gasoline', notes: '', createdAt: ahora, updatedAt: ahora }]
      }
    };
  }

  // Monedas disponibles en la aplicación: dólares, bolívares y euros.
  static monedasDisponibles() {
    return [
      { valor: 'USD', etiqueta: 'Dólares (USD)' },
      { valor: 'VES', etiqueta: 'Bolívares (VES)' },
      { valor: 'EUR', etiqueta: 'Euros (EUR)' }
    ];
  }

  // Formatea bytes con Intl; no asume disponibilidad del navegador.
  static formatearBytes(valor) {
    let numero = Math.max(0, Number(valor) || 0); const unidades = ['B', 'KB', 'MB', 'GB', 'TB']; let indice = 0;
    while (numero >= 1024 && indice < unidades.length - 1) { numero /= 1024; indice++; }
    return new Intl.NumberFormat('es', { maximumFractionDigits: 1 }).format(numero) + ' ' + unidades[indice];
  }

  // Nombre de archivo seguro, sin usar texto no confiable.
  static nombreArchivo(fecha) {
    const d = new Date(fecha); const segura = isNaN(d) ? new Date() : d; const pad = n => String(n).padStart(2, '0');
    return 'en-marcha-respaldo-' + segura.getFullYear() + pad(segura.getMonth() + 1) + pad(segura.getDate()) + '-' + pad(segura.getHours()) + pad(segura.getMinutes()) + '.json';
  }

  // Construye la estructura una vez; render() solo sincroniza sus valores.
  crearEstructura() {
    const raiz = this.raiz;
    const titulo = document.createElement('h2'); titulo.id = 'ajustes-titulo'; titulo.textContent = 'Ajustes'; raiz.appendChild(titulo);
    const intro = document.createElement('p'); intro.className = 'vista-ajustes__intro';
    intro.textContent = 'Preferencias de presentación, respaldo local y estado del almacenamiento. La unidad y la moneda no cambian datos guardados.'; raiz.appendChild(intro);

    const formulario = document.createElement('form'); formulario.className = 'vista-ajustes__formulario'; formulario.noValidate = true;
    const seccion = this.crearSeccion('Preferencias', 'Preferencias de presentación');
    const tema = this.crearSelect('theme', 'Tema', [{ valor: 'light', etiqueta: 'Claro' }, { valor: 'dark', etiqueta: 'Oscuro' }]);
    const unidad = this.crearSelect('distanceUnit', 'Unidad de distancia', [{ valor: 'km', etiqueta: 'Kilómetros (km)' }, { valor: 'mi', etiqueta: 'Millas (mi)' }]);
    const moneda = this.crearSelect('currency', 'Moneda', VistaSettings.monedasDisponibles());
    const formato = this.crearSelect('dateFormat', 'Formato de fecha', [
      { valor: 'dd/MM/yyyy', etiqueta: 'Día/mes/año (dd/MM/yyyy)' }, { valor: 'MM/dd/yyyy', etiqueta: 'Mes/día/año (MM/dd/yyyy)' }, { valor: 'yyyy-MM-dd', etiqueta: 'ISO (yyyy-MM-dd)' }
    ]);
    const vehiculo = this.crearSelect('defaultVehicleId', 'Vehículo por defecto', []);
    seccion.append(tema.raiz, unidad.raiz, moneda.raiz, formato.raiz, vehiculo.raiz);
    const nota = document.createElement('p'); nota.className = 'vista-ajustes__nota';
    nota.textContent = 'La conversión km/mi solo afecta presentación y captura. No convierte históricos ni cambia importes.'; seccion.appendChild(nota);
    formulario.appendChild(seccion); raiz.appendChild(formulario);

    const urlAplicacion = VistaSettings.urlAplicacion();
    const aplicacion = this.crearSeccion('Aplicación', 'Instalación como aplicación');
    const introAplicacion = document.createElement('p'); introAplicacion.className = 'vista-ajustes__nota';
    introAplicacion.textContent = 'Instala En Marcha en este dispositivo para abrirla desde su propio ícono, sin la barra del navegador.';
    aplicacion.appendChild(introAplicacion);
    const accionesAplicacion = document.createElement('div'); accionesAplicacion.className = 'vista-ajustes__acciones';
    const instalarApp = this.crearBoton('instalar-app', 'Instalar como app', accionesAplicacion);
    aplicacion.appendChild(accionesAplicacion);
    const estadoInstalacion = document.createElement('p'); estadoInstalacion.className = 'vista-ajustes__resumen';
    estadoInstalacion.id = 'ajustes-instalar-estado';
    estadoInstalacion.setAttribute('aria-live', 'polite'); estadoInstalacion.textContent = 'Comprobando instalación…';
    aplicacion.appendChild(estadoInstalacion);

    const bloqueQr = document.createElement('div'); bloqueQr.className = 'vista-ajustes__qr';
    const tituloQr = document.createElement('h4'); tituloQr.textContent = 'Compartir la app'; bloqueQr.appendChild(tituloQr);
    const qr = typeof CodigoQR === 'function' ? new CodigoQR(bloqueQr, { texto: urlAplicacion, clase: 'vista-ajustes__qr-imagen' }) : null;
    if (qr) qr.crear();
    const enlaceQr = document.createElement('a'); enlaceQr.className = 'vista-ajustes__qr-enlace';
    enlaceQr.href = urlAplicacion; enlaceQr.textContent = urlAplicacion;
    bloqueQr.appendChild(enlaceQr);
    const notaQr = document.createElement('p'); notaQr.className = 'vista-ajustes__nota';
    notaQr.textContent = 'Escanea el código con la cámara de un teléfono para abrir En Marcha ahí y elegir «Instalar como app».';
    bloqueQr.appendChild(notaQr);
    aplicacion.appendChild(bloqueQr);
    raiz.appendChild(aplicacion);
    if (qr) this.componentes.qr = qr;

    const respaldo = this.crearSeccion('Respaldo', 'Respaldo local'); const acciones = document.createElement('div'); acciones.className = 'vista-ajustes__acciones';
    const exportar = this.crearBoton('exportar', 'Exportar respaldo', acciones);
    const etiquetaArchivo = document.createElement('label'); etiquetaArchivo.className = 'vista-ajustes__archivo'; etiquetaArchivo.textContent = 'Importar respaldo (JSON)';
    const archivo = document.createElement('input'); archivo.type = 'file'; archivo.accept = 'application/json,.json'; archivo.name = 'respaldo'; etiquetaArchivo.appendChild(archivo); acciones.appendChild(etiquetaArchivo); respaldo.appendChild(acciones);
    const resumenArchivo = document.createElement('p'); resumenArchivo.className = 'vista-ajustes__resumen'; resumenArchivo.setAttribute('aria-live', 'polite'); respaldo.appendChild(resumenArchivo);
    const instrucciones = document.createElement('p'); instrucciones.className = 'vista-ajustes__nota';
    instrucciones.textContent = 'schemaVersion 1 · app vehicle-maintenance · se valida antes de reemplazar · conserva IDs · respaldo atómico.'; respaldo.appendChild(instrucciones);
    const persistencia = document.createElement('div'); persistencia.className = 'vista-ajustes__acciones'; const pedirPersistencia = this.crearBoton('solicitar-persistencia', 'Solicitar almacenamiento persistente', persistencia); respaldo.appendChild(persistencia);
    const almacenamiento = document.createElement('p'); almacenamiento.className = 'vista-ajustes__almacenamiento'; almacenamiento.setAttribute('aria-live', 'polite'); almacenamiento.textContent = 'Calculando almacenamiento…'; respaldo.appendChild(almacenamiento); raiz.appendChild(respaldo);

    const datos = this.crearSeccion('Datos de ejemplo', 'Datos de ejemplo'); const explicacion = document.createElement('p'); explicacion.className = 'vista-ajustes__nota';
    explicacion.textContent = 'Carga un vehículo, servicio, repuesto y carga de ejemplo. Reemplaza los datos actuales; las preferencias se conservan.'; datos.appendChild(explicacion);
    const accionesDatos = document.createElement('div'); accionesDatos.className = 'vista-ajustes__acciones'; this.crearBoton('datos-ejemplo', 'Cargar datos de ejemplo', accionesDatos); datos.appendChild(accionesDatos); raiz.appendChild(datos);
    const estado = document.createElement('div'); estado.className = 'vista-ajustes__estado'; raiz.appendChild(estado);

    const peligro = this.crearSeccion('Borrar todo', 'Borrar todo'); const aviso = document.createElement('p'); aviso.className = 'vista-ajustes__nota';
    aviso.textContent = 'Borra vehículos, servicios, repuestos, cargas y preferencias. No se puede deshacer; exporta un respaldo antes.'; peligro.appendChild(aviso);
    const accionesPeligro = document.createElement('div'); accionesPeligro.className = 'vista-ajustes__acciones'; const borrarTodo = this.crearBoton('borrar-todo', 'Borrar todo', accionesPeligro); borrarTodo.classList.add('vista-ajustes__boton--peligro'); peligro.appendChild(accionesPeligro); raiz.appendChild(peligro);

    Object.assign(this.elementos, {
      theme: tema.control, distanceUnit: unidad.control, currency: moneda.control, dateFormat: formato.control, defaultVehicleId: vehiculo.control,
      formulario, exportar, archivo, resumenArchivo, pedirPersistencia, almacenamiento, estado, borrarTodo,
      instalarApp, estadoInstalacion
    });
  }

  // Crea ConfirmDialog para importar, ejemplo y borrar, con contenido propio.
  crearDialogos() {
    const infoImportar = document.createElement('div'); infoImportar.className = 'vista-ajustes__confirmacion';
    const aplicar = document.createElement('label'); const aplicarInput = document.createElement('input');
    aplicarInput.type = 'checkbox'; aplicarInput.name = 'aplicarPreferencias'; aplicar.append(aplicarInput, document.createTextNode('Aplicar también las preferencias del archivo')); infoImportar.appendChild(aplicar);
    const resumenImportacion = document.createElement('p'); resumenImportacion.className = 'vista-ajustes__resumen'; infoImportar.appendChild(resumenImportacion);
    this.elementos.aplicarPreferencias = aplicarInput; this.elementos.resumenImportacion = resumenImportacion;

    this.componentes.dialogoImportar = new ConfirmDialog(this.contenedor, {
      titulo: 'Importar respaldo', mensaje: 'Esto reemplaza todos los datos actuales. ¿Continuar?', detalle: '', contenido: infoImportar,
      confirmarTexto: 'Importar y reemplazar', cancelarTexto: 'Cancelar'
    });
    this.componentes.dialogoImportar.crear(); this.escuchar(this.componentes.dialogoImportar.raiz, 'confirmar', () => this.importar());

    this.componentes.dialogoEjemplo = new ConfirmDialog(this.contenedor, {
      titulo: 'Cargar datos de ejemplo', mensaje: 'Se reemplazarán los datos actuales por ejemplos ficticios.',
      detalle: 'Exporta un respaldo primero si no quieres perder información.', confirmarTexto: 'Cargar ejemplo', cancelarTexto: 'Cancelar'
    });
    this.componentes.dialogoEjemplo.crear(); this.escuchar(this.componentes.dialogoEjemplo.raiz, 'confirmar', () => this.cargarDatosEjemplo());

    const confirmacion = document.createElement('div'); confirmacion.className = 'vista-ajustes__confirmacion';
    const etiqueta = document.createElement('label'); etiqueta.textContent = 'Escribe BORRAR TODO para confirmar';
    const campo = document.createElement('input'); campo.type = 'text'; campo.name = 'confirmacionBorrado'; campo.autocomplete = 'off'; campo.required = true; campo.setAttribute('aria-describedby', 'ajustes-error-borrado'); etiqueta.appendChild(campo);
    const error = document.createElement('p'); error.id = 'ajustes-error-borrado'; error.className = 'vista-ajustes__error'; error.hidden = true; confirmacion.append(etiqueta, error);
    this.elementos.campoBorrado = campo; this.elementos.errorBorrado = error;
    this.componentes.dialogoBorrar = new ConfirmDialog(this.contenedor, {
      titulo: 'Borrar todos los datos', mensaje: 'No hay copia de seguridad automática.', detalle: 'Se borrarán los cuatro stores y las preferencias.', contenido: confirmacion,
      confirmarTexto: 'Borrar todo', cancelarTexto: 'Cancelar'
    });
    this.componentes.dialogoBorrar.crear(); this.escuchar(this.componentes.dialogoBorrar.raiz, 'confirmar', evento => this.borrarTodo(evento));
  }

  // Crea una sección accesible.
  crearSeccion(tituloTexto, aria) {
    const seccion = document.createElement('section'); seccion.className = 'vista-ajustes__seccion'; seccion.setAttribute('aria-label', aria || tituloTexto);
    const titulo = document.createElement('h3'); titulo.textContent = tituloTexto; seccion.appendChild(titulo); return seccion;
  }

  // Crea un campo select con etiqueta y control.
  crearSelect(nombre, etiquetaTexto, opciones) {
    const raiz = document.createElement('div'); raiz.className = 'vista-ajustes__campo'; const etiqueta = document.createElement('label'); etiqueta.textContent = etiquetaTexto;
    const control = document.createElement('select'); control.name = nombre;
    opciones.forEach(op => { const opcion = document.createElement('option'); opcion.value = op.valor; opcion.textContent = op.etiqueta; control.appendChild(opcion); });
    etiqueta.appendChild(control); raiz.appendChild(etiqueta); return { raiz, control };
  }

  // Crea un botón y lo agrega al contenedor propio.
  crearBoton(accion, texto, contenedor) {
    const boton = document.createElement('button'); boton.type = 'button'; boton.className = 'vista-ajustes__boton'; boton.dataset.accion = accion; boton.textContent = texto; contenedor.appendChild(boton); return boton;
  }

  // Registra un listener para liberarlo al destruir.
  escuchar(elemento, tipo, funcion) { elemento.addEventListener(tipo, funcion); this.oyentes.push({ elemento, tipo, funcion }); }

  // Devuelve una copia del estado para restaurar sin compartir referencias.
  obtenerEstado() { return { preferencias: Object.assign({}, this.preferencias), vehiculos: this.vehiculos.slice() }; }

  // Libera diálogos, eventos y saca la vista del DOM.
  destruir() {
    this.destruido = true; this.token++; this.respaldoPendiente = null;
    if (this.quitarSuscripcionInstalacion) { this.quitarSuscripcionInstalacion(); this.quitarSuscripcionInstalacion = null; }
    Object.values(this.componentes).forEach(c => { if (c && typeof c.destruir === 'function') c.destruir(); }); this.componentes = {};
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion)); this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null; this.elementos = {}; this.vehiculos = [];
  }
}

VistaSettings.PREFERENCIAS = ['theme', 'distanceUnit', 'currency', 'dateFormat', 'defaultVehicleId'];
VistaSettings.FRASE_BORRAR = 'BORRAR TODO';
