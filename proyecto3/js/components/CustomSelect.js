// Desplegable personalizado (CustomSelect)
//
// Mejora progresivamente los <select> nativos con un botón y un listbox
// estilizado con los tokens del tema, manteniendo el <select> original como
// fuente de verdad (valor, opciones dinámicas y evento `change`).
class CustomSelect {
  constructor(select) {
    this.select = select;
    this.raiz = null;
    this.boton = null;
    this.etiqueta = null;
    this.lista = null;
    this.abierto = false;
    this.observadorSelect = null;
    this.oyenteFuera = null;
    this.oyenteCambio = null;
  }

  // Envuelve el <select> y monta el botón + listbox personalizado.
  crear() {
    if (!this.select || this.select.dataset.selectPersonalizado === '1') return null;
    this.select.dataset.selectPersonalizado = '1';

    this.raiz = Dom.crear('div', { clase: 'select-personalizado' });
    this.select.parentNode.insertBefore(this.raiz, this.select);
    this.raiz.appendChild(this.select);
    this.select.classList.add('select-personalizado__nativo');
    this.select.tabIndex = -1;
    this.select.setAttribute('aria-hidden', 'true');

    this.etiqueta = Dom.crear('span', { clase: 'select-personalizado__texto' });
    const flecha = Dom.svg(['M6 9l6 6 6-6'], {
      tamano: 16,
      clase: 'select-personalizado__flecha'
    });

    this.boton = Dom.crear('button', {
      clase: 'select-personalizado__boton',
      atributos: {
        type: 'button',
        'aria-haspopup': 'listbox',
        'aria-expanded': 'false'
      },
      hijos: [this.etiqueta, flecha]
    });

    this.lista = Dom.crear('ul', {
      clase: 'select-personalizado__lista',
      atributos: {
        role: 'listbox',
        tabindex: '-1',
        hidden: ''
      }
    });

    this.raiz.append(this.boton, this.lista);
    this.sincronizar();
    this.configurarEventos();
    return this.raiz;
  }

  // Sincroniza las opciones y el texto seleccionado desde el <select> nativo.
  sincronizar() {
    if (!this.select || !this.boton || !this.lista) return;
    const opciones = Array.from(this.select.options || []);
    const seleccionada = opciones[this.select.selectedIndex] || opciones[0] || null;
    const esVacia = !seleccionada || seleccionada.value === '';

    this.etiqueta.textContent = seleccionada ? seleccionada.textContent : 'Seleccionar...';
    this.boton.classList.toggle('select-personalizado__boton--vacio', esVacia);
    this.boton.disabled = Boolean(this.select.disabled);

    Dom.limpiar(this.lista);
    opciones.forEach((opcion, indice) => {
      const activa = indice === this.select.selectedIndex;
      const item = Dom.crear('li', {
        clase: [
          'select-personalizado__opcion',
          activa ? 'select-personalizado__opcion--activa' : '',
          opcion.disabled ? 'select-personalizado__opcion--deshabilitada' : ''
        ].filter(Boolean),
        texto: opcion.textContent,
        datos: { valor: opcion.value, indice: String(indice) },
        atributos: {
          role: 'option',
          'aria-selected': activa ? 'true' : 'false'
        },
        eventos: {
          click: (e) => {
            e.stopPropagation();
            if (opcion.disabled) return;
            this.seleccionarIndice(indice);
            this.cerrar();
            this.boton.focus();
          }
        }
      });
      this.lista.appendChild(item);
    });
  }

  // Actualiza el <select> nativo y dispara su evento `change`.
  seleccionarIndice(indice) {
    if (!this.select || indice < 0 || indice >= this.select.options.length) return;
    if (this.select.selectedIndex !== indice) {
      this.select.selectedIndex = indice;
      this.select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    this.sincronizar();
  }

  abrir() {
    if (this.abierto || !this.boton || this.boton.disabled) return;
    CustomSelect.cerrarOtros(this);
    if (typeof CustomDate === 'function') CustomDate.cerrarOtros(null);
    if (typeof CustomAutocomplete === 'function') CustomAutocomplete.cerrarOtros(null);
    this.abierto = true;
    this.raiz.classList.add('select-personalizado--abierto');
    this.boton.setAttribute('aria-expanded', 'true');
    this.lista.hidden = false;

    const activa = this.lista.querySelector('.select-personalizado__opcion--activa');
    if (activa && typeof activa.scrollIntoView === 'function') {
      activa.scrollIntoView({ block: 'nearest' });
    }
  }

  cerrar() {
    if (!this.abierto || !this.boton) return;
    this.abierto = false;
    this.raiz.classList.remove('select-personalizado--abierto');
    this.boton.setAttribute('aria-expanded', 'false');
    this.lista.hidden = true;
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
      const total = this.select.options.length;
      if (!total) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!this.abierto) this.abrir();
        else this.seleccionarIndice(Math.min(this.select.selectedIndex + 1, total - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!this.abierto) this.abrir();
        else this.seleccionarIndice(Math.max(this.select.selectedIndex - 1, 0));
      } else if (e.key === 'Escape' && this.abierto) {
        e.preventDefault();
        this.cerrar();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.alternar();
      }
    });

    this.oyenteCambio = () => this.sincronizar();
    this.select.addEventListener('change', this.oyenteCambio);

    this.oyenteFuera = (e) => {
      if (this.abierto && this.raiz && !this.raiz.contains(e.target)) {
        this.cerrar();
      }
    };
    document.addEventListener('click', this.oyenteFuera);

    // Sincroniza si la vista agrega/cambia <option> de forma asíncrona.
    this.observadorSelect = new MutationObserver(() => this.sincronizar());
    this.observadorSelect.observe(this.select, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled']
    });
  }

  // Mejora todos los <select> dentro de un contenedor que aún no estén envueltos.
  static mejorarTodos(raiz = document) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return;
    raiz.querySelectorAll('select:not([data-select-personalizado="1"])').forEach((sel) => {
      if (sel.multiple) return;
      const instancia = new CustomSelect(sel);
      instancia.crear();
      CustomSelect.instancias.add(instancia);
    });
  }

  static cerrarOtros(actual) {
    CustomSelect.instancias.forEach((inst) => {
      if (inst !== actual && inst.abierto) inst.cerrar();
    });
  }

  // Observa el DOM para mejorar automáticamente los <select> al cambiar de vista.
  static iniciarObservador() {
    if (CustomSelect.observadorGlobal || typeof document === 'undefined') return;
    CustomSelect.mejorarTodos(document.body);
    CustomSelect.observadorGlobal = new MutationObserver((mutaciones) => {
      for (const mut of mutaciones) {
        for (const nodo of mut.addedNodes) {
          if (nodo.nodeType !== 1) continue;
          if (nodo.tagName === 'SELECT') {
            CustomSelect.mejorarTodos(nodo.parentNode || document.body);
          } else if (nodo.querySelector && nodo.querySelector('select')) {
            CustomSelect.mejorarTodos(nodo);
          }
        }
      }
    });
    CustomSelect.observadorGlobal.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}

CustomSelect.instancias = new Set();
CustomSelect.observadorGlobal = null;
