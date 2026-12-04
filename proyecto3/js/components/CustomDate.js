// Selector de fecha personalizado (CustomDate)
//
// Mejora progresivamente los <input type="date"> y <input type="datetime-local">
// nativos con un botón y un calendario en español estilizado con los tokens del
// tema, manteniendo el <input> original como fuente de verdad (valor ISO
// YYYY-MM-DD o YYYY-MM-DDTHH:mm, min/max y eventos). En fecha y hora el panel
// agrega controles propios para la hora y los minutos.
class CustomDate {
  constructor(input) {
    this.input = input;
    this.esFechaHora = Boolean(input) && input.type === 'datetime-local';
    this.hora = 0;
    this.minuto = 0;
    this.raiz = null;
    this.boton = null;
    this.texto = null;
    this.panel = null;
    this.tituloMes = null;
    this.cuadricula = null;
    this.horaValor = null;
    this.minutoValor = null;
    this.abierto = false;
    this.mesVisible = new Date();
    this.oyenteFuera = null;
    this.oyenteCambio = null;
    this.observadorAttr = null;
  }

  // Envuelve el <input> y monta el botón + calendario.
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

  // Construye el diálogo del calendario mensual y, si corresponde, la hora.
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

    const hijos = [cabecera, semana, this.cuadricula];
    if (this.esFechaHora) hijos.push(this.crearBloqueHora());
    hijos.push(this.crearPie());

    return Dom.crear('div', {
      clase: 'fecha-personalizada__panel',
      atributos: {
        role: 'dialog',
        'aria-label': this.esFechaHora ? 'Seleccionar fecha y hora' : 'Seleccionar fecha',
        hidden: ''
      },
      hijos
    });
  }

  // Crea el bloque de hora y minutos con flechas propias.
  crearBloqueHora() {
    this.horaValor = Dom.crear('span', {
      clase: 'fecha-personalizada__hora-valor',
      datos: { valor: 'hora' },
      texto: '00'
    });
    this.minutoValor = Dom.crear('span', {
      clase: 'fecha-personalizada__hora-valor',
      datos: { valor: 'minuto' },
      texto: '00'
    });

    const grupo = (unidad, valor) =>
      Dom.crear('div', {
        clase: 'fecha-personalizada__hora-grupo',
        hijos: [
          Dom.crear('button', {
            clase: 'fecha-personalizada__hora-boton',
            atributos: {
              type: 'button',
              'aria-label': unidad === 'hora' ? 'Subir hora' : 'Subir minutos'
            },
            datos: { accion: unidad + '-arriba' },
            hijos: [Dom.svg(['M6 15l6-6 6 6'], { tamano: 14 })],
            eventos: { click: (e) => this.ajustarHora(unidad, e, 1) }
          }),
          valor,
          Dom.crear('button', {
            clase: 'fecha-personalizada__hora-boton',
            atributos: {
              type: 'button',
              'aria-label': unidad === 'hora' ? 'Bajar hora' : 'Bajar minutos'
            },
            datos: { accion: unidad + '-abajo' },
            hijos: [Dom.svg(['M6 9l6 6 6-6'], { tamano: 14 })],
            eventos: { click: (e) => this.ajustarHora(unidad, e, -1) }
          })
        ]
      });

    return Dom.crear('div', {
      clase: 'fecha-personalizada__hora',
      hijos: [
        Dom.crear('span', {
          clase: 'fecha-personalizada__hora-etiqueta',
          texto: 'Hora'
        }),
        grupo('hora', this.horaValor),
        Dom.crear('span', {
          clase: 'fecha-personalizada__hora-separador',
          texto: ':'
        }),
        grupo('minuto', this.minutoValor)
      ]
    });
  }

  // Crea el pie con las acciones del panel.
  crearPie() {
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

    const btnRapido = Dom.crear('button', {
      clase: ['boton', 'boton--secundario', 'fecha-personalizada__accion'],
      texto: this.esFechaHora ? 'Ahora' : 'Hoy',
      atributos: { type: 'button' },
      eventos: {
        click: (e) => {
          e.stopPropagation();
          const ahora = new Date();
          const hoyIso = CustomDate.aIso(ahora);
          if (!this.estaEnRango(hoyIso)) return;
          if (this.esFechaHora) {
            this.hora = ahora.getHours();
            this.minuto = ahora.getMinutes();
            this.refrescarHora();
            this.fijarValor(CustomDate.aFechaHora(ahora));
          } else {
            this.fijarValor(hoyIso);
          }
          this.cerrar();
          this.boton.focus();
        }
      }
    });

    const acciones = [btnLimpiar, btnRapido];
    if (this.esFechaHora) {
      acciones.push(
        Dom.crear('button', {
          clase: ['boton', 'fecha-personalizada__accion'],
          texto: 'Listo',
          atributos: { type: 'button' },
          eventos: {
            click: (e) => {
              e.stopPropagation();
              this.cerrar();
              this.boton.focus();
            }
          }
        })
      );
    }

    return Dom.crear('div', {
      clase: 'fecha-personalizada__pie',
      hijos: acciones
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

  // Actualiza el texto del botón según el valor y la preferencia de formato.
  sincronizar() {
    if (!this.input || !this.boton || !this.texto) return;
    const valor = this.input.value || '';
    const esVacia = valor === '';
    if (this.esFechaHora) {
      const partes = CustomDate.separarFechaHora(valor);
      this.texto.textContent = esVacia || !partes
        ? 'Seleccionar fecha y hora'
        : CustomDate.formatear(partes.fecha) + ' · ' + partes.hora + ':' + partes.minuto;
    } else {
      this.texto.textContent = esVacia ? 'Seleccionar fecha' : CustomDate.formatear(valor);
    }
    this.boton.classList.toggle('fecha-personalizada__boton--vacio', esVacia);
    this.boton.disabled = Boolean(this.input.disabled);

    const fechaBase = this.esFechaHora
      ? (CustomDate.separarFechaHora(valor) || {}).fecha
      : valor;
    const parsed = CustomDate.parsearIso(fechaBase);
    if (parsed) this.mesVisible = new Date(parsed.getFullYear(), parsed.getMonth(), 1);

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
    const seleccionado = this.esFechaHora
      ? (CustomDate.separarFechaHora(this.input.value) || {}).fecha || ''
      : this.input.value || '';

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
            this.fijarFecha(iso);
            if (!this.esFechaHora) {
              this.cerrar();
              this.boton.focus();
            }
          }
        }
      });

      this.cuadricula.appendChild(celda);
    }
  }

  // Compara una fecha ISO con los límites del input (admite fecha y hora).
  estaEnRango(iso) {
    const recortar = (valor) => String(valor || '').slice(0, 10);
    const min = recortar(this.input.getAttribute('min'));
    const max = recortar(this.input.getAttribute('max'));
    if (min && iso < min) return false;
    if (max && iso > max) return false;
    return true;
  }

  // Fija la fecha; en fecha y hora conserva la hora elegida en el panel.
  fijarFecha(iso) {
    if (!this.esFechaHora) {
      this.fijarValor(iso);
      return;
    }
    this.fijarValor(iso + 'T' + this.horaPanel());
  }

  // Actualiza el <input> nativo y dispara input + change.
  fijarValor(nuevo) {
    const anterior = this.input.value;
    this.input.value = nuevo;
    if (anterior !== nuevo) {
      this.input.dispatchEvent(new Event('input', { bubbles: true }));
      this.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // Devuelve la hora del panel como HH:mm.
  horaPanel() {
    return String(this.hora).padStart(2, '0') + ':' + String(this.minuto).padStart(2, '0');
  }

  // Pinta la hora y los minutos del panel.
  refrescarHora() {
    if (this.horaValor) this.horaValor.textContent = String(this.hora).padStart(2, '0');
    if (this.minutoValor) this.minutoValor.textContent = String(this.minuto).padStart(2, '0');
  }

  // Sube o baja la hora o los minutos con vuelta circular.
  ajustarHora(unidad, evento, delta) {
    evento.stopPropagation();
    if (unidad === 'hora') this.hora = (this.hora + delta + 24) % 24;
    else this.minuto = (this.minuto + delta + 60) % 60;
    this.refrescarHora();

    const partes = CustomDate.separarFechaHora(this.input.value);
    if (partes) this.fijarValor(partes.fecha + 'T' + this.horaPanel());
    else this.sincronizar();
  }

  abrir() {
    if (this.abierto || !this.boton || this.boton.disabled) return;
    CustomDate.cerrarOtros(this);
    if (typeof CustomSelect === 'function') CustomSelect.cerrarOtros(null);
    if (typeof CustomAutocomplete === 'function') CustomAutocomplete.cerrarOtros(null);

    if (this.esFechaHora) {
      const partes = CustomDate.separarFechaHora(this.input.value);
      const ahora = new Date();
      this.hora = partes ? Number(partes.hora) : ahora.getHours();
      this.minuto = partes ? Number(partes.minuto) : ahora.getMinutes();
      this.refrescarHora();
    }

    const fechaBase = this.esFechaHora
      ? (CustomDate.separarFechaHora(this.input.value) || {}).fecha
      : this.input.value;
    const parsed = CustomDate.parsearIso(fechaBase);
    const base = parsed || new Date();
    this.mesVisible = new Date(base.getFullYear(), base.getMonth(), 1);
    this.renderCalendario();

    this.abierto = true;
    this.raiz.classList.add('fecha-personalizada--abierto');
    this.boton.setAttribute('aria-expanded', 'true');
    this.panel.hidden = false;
    this.ajustarPanelHorizontal();
  }

  // Mantiene el calendario dentro del ancho visible, aunque el campo esté
  // cerca del borde derecho de la pantalla.
  ajustarPanelHorizontal() {
    if (!this.panel) return;
    this.panel.style.left = '';
    const margen = 8;
    const ancho = document.documentElement.clientWidth;
    const rect = this.panel.getBoundingClientRect();
    let desplazamiento = 0;
    if (rect.right > ancho - margen) {
      desplazamiento = ancho - margen - rect.right;
    }
    if (rect.left + desplazamiento < margen) {
      desplazamiento += margen - (rect.left + desplazamiento);
    }
    if (desplazamiento) this.panel.style.left = Math.round(desplazamiento) + 'px';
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

  // Devuelve fecha y hora ISO local de un Date (YYYY-MM-DDTHH:mm).
  static aFechaHora(fecha) {
    return (
      CustomDate.aIso(fecha) +
      'T' +
      String(fecha.getHours()).padStart(2, '0') +
      ':' +
      String(fecha.getMinutes()).padStart(2, '0')
    );
  }

  // Separa un valor YYYY-MM-DDTHH:mm en sus partes, o null si no coincide.
  static separarFechaHora(valor) {
    const partes = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(String(valor || ''));
    return partes ? { fecha: partes[1], hora: partes[2], minuto: partes[3] } : null;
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
      .querySelectorAll(
        'input[type="date"]:not([data-fecha-personalizada="1"]), input[type="datetime-local"]:not([data-fecha-personalizada="1"])'
      )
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
          if (nodo.tagName === 'INPUT' && (nodo.type === 'date' || nodo.type === 'datetime-local')) {
            CustomDate.mejorarTodos(nodo.parentNode || document.body);
          } else if (
            nodo.querySelector &&
            nodo.querySelector('input[type="date"], input[type="datetime-local"]')
          ) {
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
