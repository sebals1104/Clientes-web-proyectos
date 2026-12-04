// Punto de entrada de En Marcha
//
// Carga los datos de ejemplo la primera vez (si la base está vacía), aplica la
// preferencia de tema, construye la barra de navegación, inicializa el Toast
// global y registra las doce rutas de la SPA en el Router.
(function () {
  const ENLACES_NAV = [
    { ruta: 'dashboard', texto: 'Resumen' },
    { ruta: 'vehicles', texto: 'Vehículos' },
    { ruta: 'services', texto: 'Servicios' },
    { ruta: 'parts', texto: 'Repuestos' },
    { ruta: 'fuel', texto: 'Combustible' },
    { ruta: 'history', texto: 'Historial' },
    { ruta: 'settings', texto: 'Ajustes' }
  ];

  // Sincroniza el atributo data-tema en <html> según Prefs.
  function obtenerTemaActual() {
    if (typeof Prefs !== 'undefined' && typeof Prefs.leer === 'function') {
      const prefs = Prefs.leer();
      return prefs && prefs.theme === 'dark' ? 'dark' : 'light';
    }
    return document.documentElement.getAttribute('data-tema') === 'oscuro' ? 'dark' : 'light';
  }

  function aplicarTema(tema) {
    const esOscuro = tema === 'dark';
    document.documentElement.setAttribute('data-tema', esOscuro ? 'oscuro' : 'claro');
    // `only` impide que el navegador aplique su modo oscuro automático
    // (Chrome/Samsung) y deje el tema claro "oscurecido".
    document.documentElement.style.colorScheme = esOscuro ? 'only dark' : 'only light';
    const metaColor = document.querySelector('meta[name="theme-color"]');
    if (metaColor) {
      const fondo = getComputedStyle(document.documentElement)
        .getPropertyValue('--color-fondo')
        .trim();
      if (fondo) metaColor.setAttribute('content', fondo);
    }
  }

  // Carga los datos de ejemplo una sola vez, cuando la base está vacía.
  // La marca en LocalStorage sobrevive a «Borrar todo», así que no se reponen.
  // La versión 2 reemplaza el ejemplo antiguo (una sola fila) por el variado.
  async function sembrarDatosIniciales() {
    const marca = 'vm.demoInicial';
    let version = null;
    try {
      version = localStorage.getItem(marca);
    } catch (_) {
      return;
    }
    if (version === '2') return;

    try {
      const [vehiculos, servicios, repuestos, cargas] = await Promise.all([
        DB.todos('vehicles'),
        DB.todos('services'),
        DB.todos('parts'),
        DB.todos('fuelLogs')
      ]);
      const vacio = vehiculos.length === 0 && servicios.length === 0 && repuestos.length === 0 && cargas.length === 0;
      const demoAntiguo = version === '1' &&
        vehiculos.length === 1 && servicios.length === 1 && repuestos.length === 1 && cargas.length === 1 &&
        vehiculos[0].alias === 'Vehículo ejemplo' && repuestos[0].name === 'Filtro ejemplo';
      const correspondeSembrar = version === null ? vacio : demoAntiguo;
      if (correspondeSembrar && typeof Respaldo !== 'undefined' && typeof VistaSettings === 'function') {
        await Respaldo.importar(VistaSettings.datosEjemplo(), { aplicarPreferencias: false });
      }
    } catch (error) {
      console.warn('No se pudieron cargar los datos de ejemplo:', error);
    }

    try {
      localStorage.setItem(marca, '2');
    } catch (_) {
      // Sin LocalStorage la aplicación sigue funcionando sin la marca.
    }
  }

  // Crea el botón de cambio rápido entre tema claro y oscuro en la cabecera.
  function crearBotonTema(cabecera) {
    if (!cabecera) return null;
    const boton = Dom.crear('button', {
      clase: ['boton', 'boton--secundario', 'cabecera__tema'],
      atributos: { type: 'button' }
    });

    const sincronizar = () => {
      const oscuro = obtenerTemaActual() === 'dark';
      Dom.limpiar(boton);
      const icono = Dom.svg(
        oscuro
          ? [
              'M12 3v2',
              'M12 19v2',
              'M4.93 4.93l1.41 1.41',
              'M17.66 17.66l1.41 1.41',
              'M3 12h2',
              'M19 12h2',
              'M6.34 17.66l-1.41 1.41',
              'M19.07 4.93l-1.41 1.41',
              'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
            ]
          : ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
        { tamano: 16, clase: 'cabecera__tema-icono' }
      );
      const etiqueta = Dom.crear('span', { texto: oscuro ? 'Claro' : 'Oscuro' });
      boton.append(icono, etiqueta);
      boton.setAttribute(
        'aria-label',
        oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'
      );
      boton.setAttribute('aria-pressed', oscuro ? 'true' : 'false');
    };

    boton.addEventListener('click', () => {
      const siguiente = obtenerTemaActual() === 'dark' ? 'light' : 'dark';
      if (typeof Prefs !== 'undefined' && typeof Prefs.actualizar === 'function') {
        Prefs.actualizar({ theme: siguiente });
      }
      aplicarTema(siguiente);
      sincronizar();
      const selectTema = document.querySelector('select[name="theme"]');
      if (selectTema && selectTema.value !== siguiente) {
        selectTema.value = siguiente;
      }
    });

    document.addEventListener('ajustes:cambio', () => sincronizar());
    sincronizar();

    const botonInstalar = cabecera.querySelector('.pwa-instalar');
    if (botonInstalar) {
      cabecera.insertBefore(boton, botonInstalar);
    } else {
      cabecera.appendChild(boton);
    }
    return boton;
  }

  // Construye los enlaces principales de navegación y marca el activo.
  function construirNavegacion(nav) {
    if (!nav) return;
    Dom.limpiar(nav);
    ENLACES_NAV.forEach(({ ruta, texto }) => {
      const enlace = Dom.crear('a', {
        clase: 'barra-navegacion__enlace',
        texto,
        datos: { ruta },
        atributos: { href: '#/' + ruta }
      });
      nav.appendChild(enlace);
    });
  }

  // Resalta el enlace correspondiente a la ruta activa.
  function actualizarNavegacionActiva(nav) {
    if (!nav) return;
    const hash = (location.hash || '#/dashboard').replace(/^#\/?/, '');
    const segmento = hash.split('/')[0] || 'dashboard';
    const mapa = {
      vehicle: 'vehicles',
      service: 'services',
      part: 'parts'
    };
    const activo = mapa[segmento] || segmento;

    nav.querySelectorAll('.barra-navegacion__enlace').forEach((enlace) => {
      const coincide = enlace.dataset.ruta === activo;
      enlace.classList.toggle('barra-navegacion__enlace--activo', coincide);
      if (coincide) {
        enlace.setAttribute('aria-current', 'page');
      } else {
        enlace.removeAttribute('aria-current');
      }
    });
  }

  // Aplica el tema y los datos iniciales, y arranca la aplicación.
  async function iniciarAplicacion() {
    const contenedorVista = document.getElementById('vista');
    const nav = document.getElementById('barra-navegacion');
    const cabecera = document.querySelector('.cabecera');
    if (!contenedorVista || typeof Router !== 'function') return;

    aplicarTema(obtenerTemaActual());
    await sembrarDatosIniciales();
    construirNavegacion(nav);
    crearBotonTema(cabecera);

    const toast = typeof Toast === 'function' ? new Toast(document.body) : null;
    if (toast) toast.crear();

    const rutas = [
      {
        patron: 'dashboard',
        titulo: 'Resumen',
        fabrica: (el) => new VistaResumen(el, { toast })
      },
      {
        patron: 'vehicles',
        titulo: 'Vehículos',
        fabrica: (el) => new VistaVehiculos(el, { toast })
      },
      {
        patron: 'vehicle/:id',
        titulo: 'Vehículo',
        fabrica: (el, params) => new VistaVehiculoDetalle(el, { id: params.id, toast })
      },
      {
        patron: 'services',
        titulo: 'Servicios',
        fabrica: (el) => new VistaServicios(el, { toast })
      },
      {
        patron: 'service/new',
        titulo: 'Nuevo servicio',
        fabrica: (el) => new VistaServicioFormulario(el, { toast })
      },
      {
        patron: 'service/:id',
        titulo: 'Servicio',
        fabrica: (el, params) => new VistaServicioDetalle(el, { id: params.id, toast })
      },
      {
        patron: 'parts',
        titulo: 'Repuestos',
        fabrica: (el) => new VistaParts(el, { toast })
      },
      {
        patron: 'part/new',
        titulo: 'Nuevo repuesto',
        fabrica: (el) => new VistaPartForm(el, { toast })
      },
      {
        patron: 'part/:id',
        titulo: 'Repuesto',
        fabrica: (el, params) => new VistaPartDetail(el, { id: params.id, toast })
      },
      {
        patron: 'fuel',
        titulo: 'Combustible',
        fabrica: (el) => new VistaFuel(el, { toast })
      },
      {
        patron: 'history',
        titulo: 'Historial',
        fabrica: (el) => new VistaHistory(el, { toast })
      },
      {
        patron: 'settings',
        titulo: 'Ajustes',
        fabrica: (el) => new VistaSettings(el, { toast })
      }
    ];

    const router = new Router(contenedorVista, {
      tituloBase: 'En Marcha',
      porDefecto: 'dashboard',
      rutas
    });

    window.addEventListener('hashchange', () => actualizarNavegacionActiva(nav));
    router.iniciar();
    actualizarNavegacionActiva(nav);
    if (typeof CustomSelect === 'function') {
      CustomSelect.iniciarObservador();
    }
    if (typeof CustomDate === 'function') {
      CustomDate.iniciarObservador();
    }
    if (typeof CustomNumber === 'function') {
      CustomNumber.iniciarObservador();
    }
    if (typeof CustomAutocomplete === 'function') {
      CustomAutocomplete.iniciarObservador();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciarAplicacion);
  } else {
    iniciarAplicacion();
  }
})();
