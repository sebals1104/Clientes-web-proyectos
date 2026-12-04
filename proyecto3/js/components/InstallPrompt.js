// Botón de instalación PWA (InstallPrompt) (#72)
//
// Muestra un botón accesible para instalar En Marcha como aplicación y lo oculta
// una vez instalada o cuando el navegador no ofrece la instalación. El evento
// nativo lo captura `Instalacion`, compartido con la vista de Ajustes.
class InstallPrompt {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props || {};
    this.boton = null;
    this.quitarSuscripcion = null;
    this.destruido = false;
  }

  // Crea el botón de instalación (oculto hasta que el navegador lo habilite).
  crear() {
    if (!this.contenedor) return null;

    this.boton = Dom.crear('button', {
      clase: ['boton', 'boton--secundario', 'pwa-instalar'],
      texto: 'Instalar app',
      atributos: {
        type: 'button',
        hidden: '',
        'aria-label': 'Instalar En Marcha en este dispositivo'
      },
      hijos: [
        Dom.svg(
          [
            'M12 3v12',
            'M7 10l5 5 5-5',
            'M5 19h14'
          ],
          { tamano: 16, clase: 'pwa-instalar__icono' }
        )
      ],
      eventos: {
        click: () => this.instalar()
      }
    });

    // Reordena para que el icono preceda al texto.
    if (this.boton.firstChild && this.boton.lastChild) {
      this.boton.insertBefore(this.boton.lastChild, this.boton.firstChild);
    }

    this.contenedor.appendChild(this.boton);
    this.configurarEventos();
    return this.boton;
  }

  // Comparte con Ajustes el estado de instalación capturado por Instalacion.
  configurarEventos() {
    if (typeof Instalacion !== 'object') return;
    Instalacion.iniciar();
    this.quitarSuscripcion = Instalacion.alCambiar(estado => this.refrescar(estado));
    this.refrescar();
  }

  // Muestra el botón solo si la instalación está disponible y no instalada.
  refrescar(estado) {
    if (this.destruido || !this.boton) return;
    const actual = estado || (typeof Instalacion === 'object' ? Instalacion.estado() : { disponible: false, instalada: false });
    this.boton.hidden = !actual.disponible || actual.instalada;
  }

  // Lanza el diálogo nativo de instalación si está disponible.
  async instalar() {
    if (this.destruido || !this.boton || typeof Instalacion !== 'object') return;
    this.boton.disabled = true;
    try {
      const resultado = await Instalacion.solicitar();
      if (resultado === 'accepted') this.boton.hidden = true;
      if (resultado === 'accepted' && typeof this.props.alInstalar === 'function') this.props.alInstalar();
    } finally {
      if (this.boton) this.boton.disabled = false;
    }
  }

  // Cancela la suscripción y quita el botón del DOM.
  destruir() {
    this.destruido = true;
    if (this.quitarSuscripcion) {
      this.quitarSuscripcion();
      this.quitarSuscripcion = null;
    }
    if (this.boton && this.boton.parentNode) {
      this.boton.parentNode.removeChild(this.boton);
    }
    this.boton = null;
  }
}
