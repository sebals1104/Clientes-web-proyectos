// Selector de fecha personalizado (CustomDate)
//
// Mejora progresivamente los <input type="date"> nativos con un botón y un
// calendario en español estilizado con los tokens del tema, manteniendo el
// <input> original como fuente de verdad (valor ISO YYYY-MM-DD, min/max y eventos).
class CustomDate {
  constructor(input) {
    this.input = input;
    this.raiz = null;
    this.boton = null;
    this.texto = null;
    this.panel = null;
    this.tituloMes = null;
    this.cuadricula = null;
    this.abierto = false;
    this.mesVisible = new Date();
    this.oyenteFuera = null;
    this.oyenteCambio = null;
    this.observadorAttr = null;
  }

  // Envuelve el <input type="date"> y monta el botón + calendario.
  crear() {
    if (!this.input || this.input.dataset.fechaPersonalizada === '1') return null;
    this.input.dataset.fechaPersonalizada = '1';

    this.raiz = Dom.crear('div', { clase: 'fecha-personalizada' });
    this.input.parentNode.insertBefore(this.raiz, this.input);
    this.raiz.appendChild(this.input);
    this.input.classList.add('fecha-personalizada__nativo');
    this.input.tabIndex = -1;
    this.input.setAttribute('aria-hidden', 'true');

    this.texto = Dom.crear('span', { clase: 'fecha-personalizada__texto' });
    const icono = Dom.svg(
      [
        'M8 2v4',
        'M16 2v4',
        'M3 10h18',
        'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'
      ],
      { tamano: 16, clase: 'fecha-personalizada__icono' }
    );

    this.boton = Dom.crear('button', {
      clase: 'fecha-personalizada__boton',
      atributos: {
        type: 'button',
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false'
      },
      hijos: [this.texto, icono]
    });

    this.panel = this.crearPanel();
    this.raiz.append(this.boton, this.panel);

    this.enlazarPropiedadValor();
    this.sincronizar();
    this.configurarEventos();
    return this.raiz;
  }

  // Construye el diálogo del calendario mensual en español.
  crearPanel() {
    const btnPrev = Dom.crear('button', {
      clase: 'fecha-personalizada__nav',
      atributos: { type: 'button', 'aria-label': 'Mes anterior' },
      hijos: [Dom.svg(['M15 18l-6-6 6-6'], { tamano: 16 })],
      eventos: {
        click: (e) => {
          e.stopPropagation();
          this.mesVisible = new Date(
            this.mesVisible.getFullYear(),
            this.mesVisible.getMonth() - 1,
            1
          );
          this.renderCalendario();
        }
      }
    });

    this.tituloMes = Dom.crear('span', { clase: 'fecha-personalizada__mes' });

    const btnSig = Dom.crear('button', {
      clase: 'fecha-personalizada__nav',
      atributos: { type: 'button', 'aria-label': 'Mes siguiente' },
      hijos: [Dom.svg(['M9 18l6-6-6-6'], { tamano: 16 })],
      eventos: {
        click: (e) => {
          e.stopPropagation();
          this.mesVisible = new Date(
            this.mesVisible.getFullYear(),
            this.mesVisible.getMonth() + 1,
            1
          );
          this.renderCalendario();
        }
      }
    });

    const cabecera = Dom.crear('div', {
      clase: 'fecha-personalizada__cabecera',
      hijos: [btnPrev, this.tituloMes, btnSig]
    });

    const semana = Dom.crear('div', {
      clase: 'fecha-personalizada__semana',
      hijos: CustomDate.DIAS_SEMANA.map((d) =>
        Dom.crear('span', { clase: 'fecha-personalizada__dia-semana', texto: d })
      )
    });

    this.cuadricula = Dom.crear('div', { clase: 'fecha-personalizada__cuadricula' });

    const btnHoy = Dom.crear('button', {
      clase: ['boton', 'boton--secundario', 'fecha-personalizada__accion'],
      texto: 'Hoy',
      atributos: { type: 'button' },
      eventos: {
        click: (e) => {
          e.stopPropagation();
          const hoyIso = CustomDate.aIso(new Date());
          if (!this.estaEnRango(hoyIso)) return;
          this.fijarValor(hoyIso);
          this.cerrar();
          this.boton.focus();
        }
      }
    });

    const btnLimpiar = Dom.crear('button', {
      clase: ['boton', 'boton--secundario', 'fecha-personalizada__accion'],
      texto: 'Limpiar',
      atributos: { type: 'button' },
      eventos: {
        click: (e) => {
          e.stopPropagation();
          this.fijarValor('');
          this.cerrar();
          this.boton.focus();
        }
      }
    });

    const pie = Dom.crear('div', {
      clase: 'fecha-personalizada__pie',
      hijos: [btnLimpiar, btnHoy]
    });

    return Dom.crear('div', {
      clase: 'fecha-personalizada__panel',
      atributos: {
        role: 'dialog',
        'aria-label': 'Seleccionar fecha',
        hidden: ''
      },
      hijos: [cabecera, semana, this.cuadricula, pie]
    });
  }

  // Intercepta asignaciones programáticas a input.value para mantener el botón sincronizado.
  enlazarPropiedadValor() {
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (!desc || !desc.get || !desc.set) return;
    const self = this;
    Object.defineProperty(this.input, 'value', {
      configurable: true,
      get() {
        return desc.get.call(this);
      },
      set(nuevoValor) {
        desc.set.call(this, nuevoValor);
        self.sincronizar();
      }
    });
  }

  // Actualiza el texto mostrado en el botón según el valor y la preferencia de formato.
  sincronizar() {
    if (!this.input || !this.boton || !this.texto) return;
    const valor = this.input.value || '';
    const esVacia = valor === '';
    this.texto.textContent = esVacia ? 'Seleccionar fecha' : CustomDate.formatear(valor);
    this.boton.classList.toggle('fecha-personalizada__boton--vacio', esVacia);
    this.boton.disabled = Boolean(this.input.disabled);
    if (!esVacia) {
      const parsed = CustomDate.parsearIso(valor);
      if (parsed) this.mesVisible = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
    }
    if (this.abierto) this.renderCalendario();
  }

  // Pinta los días del mes visible.
  renderCalendario() {
    if (!this.cuadricula || !this.tituloMes) return;
    const anio = this.mesVisible.getFullYear();
    const mes = this.mesVisible.getMonth();
    this.tituloMes.textContent = CustomDate.MESES[mes] + ' ' + anio;

    Dom.limpiar(this.cuadricula);

    const primero = new Date(anio, mes, 1);
    const desplazamiento = (primero.getDay() + 6) % 7; // Lunes = 0
    const inicio = new Date(anio, mes, 1 - desplazamiento);
    const hoyIso = CustomDate.aIso(new Date());
    const seleccionado = this.input.value || '';

    for (let i = 0; i < 42; i++) {
      const fecha = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
      const iso = CustomDate.aIso(fecha);
      const otroMes = fecha.getMonth() !== mes;
      const esHoy = iso === hoyIso;
      const esSeleccionado = iso === seleccionado;
      const deshabilitado = !this.estaEnRango(iso);

      const celda = Dom.crear('button', {
        clase: [
          'fecha-personalizada__dia',
          otroMes ? 'fecha-personalizada__dia--otro' : '',
          esHoy ? 'fecha-personalizada__dia--hoy' : '',
          esSeleccionado ? 'fecha-personalizada__dia--activo' : ''
        ].filter(Boolean),
        texto: String(fecha.getDate()),
        atributos: {
          type: 'button',
          'aria-label': CustomDate.formatear(iso),
          'aria-pressed': esSeleccionado ? 'true' : 'false',
          ...(deshabilitado ? { disabled: '' } : {})
        },
        eventos: {
          click: (e) => {
            e.stopPropagation();
            if (deshabilitado) return;
            this.fijarValor(iso);
            this.cerrar();
            this.boton.focus();
          }
        }
      });

      this.cuadricula.appendChild(celda);
    }
  }

  estaEnRango(iso) {
    const min = this.input.getAttribute('min');
    const max = this.input.getAttribute('max');
    if (min && iso < min) return false;
    if (max && iso > max) return false;
    return true;
  }

  // Actualiza el <input> nativo y dispara input + change.
  fijarValor(iso) {
    const anterior = this.input.value;
    this.input.value = iso;
    if (anterior !== iso) {
      this.input.dispatchEvent(new Event('input', { bubbles: true }));
      this.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  abrir() {
    if (this.abierto || !this.boton || this.boton.disabled) return;
    CustomDate.cerrarOtros(this);
    if (typeof CustomSelect === 'function') CustomSelect.cerrarOtros(null);
    if (typeof CustomAutocomplete === 'function') CustomAutocomplete.cerrarOtros(null);
    const parsed = CustomDate.parsearIso(this.input.value);
    const base = parsed || new Date();
    this.mesVisible = new Date(base.getFullYear(), base.getMonth(), 1);
    this.renderCalendario();

    this.abierto = true;
    this.raiz.classList.add('fecha-personalizada--abierto');
    this.boton.setAttribute('aria-expanded', 'true');
    this.panel.hidden = false;
  }

  cerrar() {
    if (!this.abierto || !this.boton) return;
    this.abierto = false;
    this.raiz.classList.remove('fecha-personalizada--abierto');
    this.boton.setAttribute('aria-expanded', 'false');
    this.panel.hidden = true;
  }

  alternar() {
    if (this.abierto) this.cerrar();
    else this.abrir();
  }

  configurarEventos() {
    this.boton.addEventListener('click', (e) => {
      e.stopPropagation();
      this.alternar();
    });

    this.boton.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.abierto) {
        e.preventDefault();
        this.cerrar();
      } else if (e.key === 'ArrowDown' && !this.abierto) {
        e.preventDefault();
        this.abrir();
      }
    });

    this.panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.cerrar();
        this.boton.focus();
      }
    });

    this.oyenteCambio = () => this.sincronizar();
    this.input.addEventListener('change', this.oyenteCambio);

    this.oyenteFuera = (e) => {
      if (this.abierto && this.raiz && !this.raiz.contains(e.target)) {
        this.cerrar();
      }
    };
    document.addEventListener('click', this.oyenteFuera);
    document.addEventListener('ajustes:cambio', this.oyenteCambio);

    this.observadorAttr = new MutationObserver(() => this.sincronizar());
    this.observadorAttr.observe(this.input, {
      attributes: true,
      attributeFilter: ['disabled', 'min', 'max']
    });
  }

  static parsearIso(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [a, m, d] = iso.split('-').map(Number);
    const fecha = new Date(a, m - 1, d);
    return isNaN(fecha) ? null : fecha;
  }

  static aIso(fecha) {
    const a = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return a + '-' + m + '-' + d;
  }

  static formatear(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    const [a, m, d] = iso.split('-');
    let formato = 'dd/MM/yyyy';
    if (typeof Prefs !== 'undefined' && typeof Prefs.leer === 'function') {
      const p = Prefs.leer();
      if (p && p.dateFormat) formato = p.dateFormat;
    }
    if (formato === 'MM/dd/yyyy') return m + '/' + d + '/' + a;
    if (formato === 'yyyy-MM-dd') return a + '-' + m + '-' + d;
    return d + '/' + m + '/' + a;
  }

  static mejorarTodos(raiz = document) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return;
    raiz
      .querySelectorAll('input[type="date"]:not([data-fecha-personalizada="1"])')
      .forEach((inp) => {
        const instancia = new CustomDate(inp);
        instancia.crear();
        CustomDate.instancias.add(instancia);
      });
  }

  static cerrarOtros(actual) {
    CustomDate.instancias.forEach((inst) => {
      if (inst !== actual && inst.abierto) inst.cerrar();
    });
  }

  static iniciarObservador() {
    if (CustomDate.observadorGlobal || typeof document === 'undefined') return;
    CustomDate.mejorarTodos(document.body);
    CustomDate.observadorGlobal = new MutationObserver((mutaciones) => {
      for (const mut of mutaciones) {
        for (const nodo of mut.addedNodes) {
          if (nodo.nodeType !== 1) continue;
          if (nodo.tagName === 'INPUT' && nodo.type === 'date') {
            CustomDate.mejorarTodos(nodo.parentNode || document.body);
          } else if (nodo.querySelector && nodo.querySelector('input[type="date"]')) {
            CustomDate.mejorarTodos(nodo);
          }
        }
      }
    });
    CustomDate.observadorGlobal.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}

CustomDate.MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];
CustomDate.DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
CustomDate.instancias = new Set();
CustomDate.observadorGlobal = null;
