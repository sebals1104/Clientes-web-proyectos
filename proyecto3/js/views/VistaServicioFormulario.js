// Vista de alta de servicio (#65)
//
// Formulario de página completa para registrar un mantenimiento o reparación,
// con tareas dinámicas. Al guardar crea el servicio y navega a su detalle.
class VistaServicioFormulario {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props;
    this.raiz = null;
    this.formulario = null;
    this.componentes = {};
    this.oyentes = [];
    this.destruido = false;
  }

  // Crea la estructura, monta los avisos y carga los vehículos activos.
  crear() {
    const raiz = document.createElement('section');
    raiz.className = 'vista-servicio-formulario';
    raiz.setAttribute('aria-labelledby', 'servicio-form-titulo');
    this.raiz = raiz;
    this.contenedor.appendChild(raiz);

    this.componentes.toast = new Toast(this.contenedor, {});
    this.componentes.toast.crear();

    this.cargar();
    return raiz;
  }

  // Carga los vehículos activos y el inventario, y pinta el formulario.
  async cargar() {
    this.raiz.replaceChildren();
    const carga = new LoadingState(this.raiz, { texto: 'Preparando formulario…' });
    carga.crear();

    let vehiculos;
    let partes;
    try {
      [vehiculos, partes] = await Promise.all([
        Vehiculos.listar(),
        Repuestos.listar()
      ]);
      vehiculos = vehiculos.filter(v => v.active !== false);
    } catch (error) {
      if (this.destruido) return;
      this.raiz.replaceChildren();
      const estado = new ErrorState(this.raiz, { mensaje: error.message || 'No se pudieron cargar los datos.' });
      estado.crear();
      return;
    }
    if (this.destruido) return;
    this.render(vehiculos, partes);
  }

  // Pinta el formulario o el estado vacío si no hay vehículos activos.
  render(vehiculos, partes) {
    this.raiz.replaceChildren();

    const acciones = document.createElement('div');
    acciones.className = 'formulario-acciones';
    const volver = document.createElement('a');
    volver.className = 'vehiculo-acciones__volver';
    volver.href = '#/services';
    volver.textContent = '← Volver';
    acciones.appendChild(volver);
    this.raiz.appendChild(acciones);

    const titulo = document.createElement('h2');
    titulo.id = 'servicio-form-titulo';
    titulo.textContent = 'Nuevo servicio';
    this.raiz.appendChild(titulo);

    if (vehiculos.length === 0) {
      const vacio = new EmptyState(this.raiz, { titulo: 'No hay vehículos activos', mensaje: 'Agrega o reactiva un vehículo para registrar servicios.' });
      vacio.crear();
      return;
    }

    this.formulario = FormularioServicio.crear(null, vehiculos, partes);
    const guardar = document.createElement('button');
    guardar.type = 'submit';
    guardar.className = 'formulario__guardar';
    guardar.textContent = 'Guardar servicio';
    this.formulario.raiz.appendChild(guardar);
    this.raiz.appendChild(this.formulario.raiz);

    this.formulario.raiz.addEventListener('submit', evento => {
      evento.preventDefault();
      this.guardar();
    });
  }

  // Valida y crea el servicio; navega a su detalle.
  async guardar() {
    if (!this.formulario || !FormularioServicio.validar(this.formulario.raiz)) return;
    const datos = FormularioServicio.leer(this.formulario.raiz);
    let servicio;
    try {
      servicio = await Servicios.crear(datos);
    } catch (error) {
      this.componentes.toast.mostrar(error.message || 'No se pudo guardar el servicio.', 'error');
      return;
    }
    this.componentes.toast.mostrar('Servicio guardado.', 'exito');
    location.hash = '#/service/' + servicio.id;
  }

  // Libera los componentes y saca su elemento del DOM.
  destruir() {
    this.destruido = true;
    Object.values(this.componentes).forEach(c => c.destruir());
    this.componentes = {};
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
