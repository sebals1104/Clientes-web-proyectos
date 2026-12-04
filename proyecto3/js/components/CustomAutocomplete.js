// Autocompletado personalizado (CustomAutocomplete)
//
// Reemplaza el desplegable nativo de <input list="..."> + <datalist> por una
// lista de sugerencias estilizada con los tokens del tema, manteniendo el
// <datalist> como fuente de opciones dinámicas.
class CustomAutocomplete {
  constructor(input) {
    this.input = input;
    this.datalist = null;
    this.raiz = null;
    this.lista = null;
    this.abierto = false;
    this.indiceActivo = -1;
    this.coincidencias = [];
    this.oyenteFuera = null;
    this.observadorDatalist = null;
  }

  // Envuelve el <input list="..."> y quita el atributo list para evitar el popup nativo.
  crear() {
    if (!this.input || this.input.dataset.autocompletar === '1') return null;
    const idLista = this.input.getAttribute('list');
    if (!idLista) return null;

    const raizBusqueda = this.input.form || this.input.closest('form') || document;
    this.datalist = raizBusqueda.querySelector('#' + CSS.escape(idLista)) || document.getElementById(idLista);
    if (!this.datalist) return null;

    this.input.dataset.autocompletar = '1';
    this.input.dataset.listaId = idLista;
    this.input.removeAttribute('list');
    this.input.setAttribute('autocomplete', 'off');
    this.input.setAttribute('role', 'combobox');
    this.input.setAttribute('aria-autocomplete', 'list');
    this.input.setAttribute('aria-expanded', 'false');

    this.raiz = Dom.crear('div', { clase: 'autocompletar' });
    this.input.parentNode.insertBefore(this.raiz, this.input);
    this.raiz.appendChild(this.input);

    this.lista = Dom.crear('ul', {
      clase: 'autocompletar__lista',
      atributos: {
        role: 'listbox',
        hidden: ''
      }
    });
    this.raiz.appendChild(this.lista);

    this.configurarEventos();
    return this.raiz;
  }

  // Obtiene las opciones actuales del <datalist> y las filtra según lo escrito.
  obtenerCoincidencias() {
    if (!this.datalist) return [];
    const consulta = (this.input.value || '').trim().toLowerCase();
    const valores = Array.from(this.datalist.querySelectorAll('option'))
      .map((op) => op.value)
      .filter(Boolean);

    if (!consulta) return valores;
    return valores.filter((v) => v.toLowerCase().includes(consulta));
  }

  // Pinta las sugerencias filtradas.
  renderLista() {
    if (!this.lista) return;
    this.coincidencias = this.obtenerCoincidencias();
    Dom.limpiar(this.lista);

    if (this.coincidencias.length === 0) {
      this.cerrar();
      return;
    }

    if (this.indiceActivo >= this.coincidencias.length) {
      this.indiceActivo = -1;
    }

    this.coincidencias.forEach((valor, indice) => {
      const activa = indice === this.indiceActivo;
      const item = Dom.crear('li', {
        clase: [
          'autocompletar__opcion',
          activa ? 'autocompletar__opcion--activa' : ''
        ].filter(Boolean),
        texto: valor,
        atributos: {
          role: 'option',
          'aria-selected': activa ? 'true' : 'false'
        },
        eventos: {
          mousedown: (e) => {
            e.preventDefault();
            this.seleccionar(valor);
          }
        }
      });
      this.lista.appendChild(item);
    });
  }

  seleccionar(valor) {
    this.input.value = valor;
    this.input.dispatchEvent(new Event('input', { bubbles: true }));
    this.input.dispatchEvent(new Event('change', { bubbles: true }));
    this.cerrar();
  }

  abrir() {
    if (this.input.disabled || this.input.readOnly) return;
    CustomAutocomplete.cerrarOtros(this);
    if (typeof CustomSelect === 'function') CustomSelect.cerrarOtros(null);
    if (typeof CustomDate === 'function') CustomDate.cerrarOtros(null);

    this.renderLista();
    if (this.coincidencias.length === 0) return;

    this.abierto = true;
    this.raiz.classList.add('autocompletar--abierto');
    this.input.setAttribute('aria-expanded', 'true');
    this.lista.hidden = false;
  }

  cerrar() {
    if (!this.abierto || !this.lista) return;
    this.abierto = false;
    this.indiceActivo = -1;
    this.raiz.classList.remove('autocompletar--abierto');
    this.input.setAttribute('aria-expanded', 'false');
    this.lista.hidden = true;
  }

  configurarEventos() {
    this.input.addEventListener('focus', () => {
      this.abrir();
    });

    this.input.addEventListener('input', () => {
      this.indiceActivo = -1;
      this.abrir();
    });

    this.input.addEventListener('keydown', (e) => {
      if (!this.abierto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        this.abrir();
        return;
      }
      if (!this.abierto) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.indiceActivo = Math.min(this.indiceActivo + 1, this.coincidencias.length - 1);
        this.renderLista();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.indiceActivo = Math.max(this.indiceActivo - 1, 0);
        this.renderLista();
      } else if (e.key === 'Enter' && this.indiceActivo >= 0) {
        e.preventDefault();
        this.seleccionar(this.coincidencias[this.indiceActivo]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.cerrar();
      }
    });

    this.oyenteFuera = (e) => {
      if (this.abierto && this.raiz && !this.raiz.contains(e.target)) {
        this.cerrar();
      }
    };
    document.addEventListener('click', this.oyenteFuera);

    this.observadorDatalist = new MutationObserver(() => {
      if (this.abierto) this.renderLista();
    });
    this.observadorDatalist.observe(this.datalist, { childList: true });
  }

  static mejorarTodos(raiz = document) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return;
    raiz
      .querySelectorAll('input[list]:not([data-autocompletar="1"])')
      .forEach((inp) => {
        const instancia = new CustomAutocomplete(inp);
        if (instancia.crear()) {
          CustomAutocomplete.instancias.add(instancia);
        }
      });
  }

  static cerrarOtros(actual) {
    CustomAutocomplete.instancias.forEach((inst) => {
      if (inst !== actual && inst.abierto) inst.cerrar();
    });
  }

  static iniciarObservador() {
    if (CustomAutocomplete.observadorGlobal || typeof document === 'undefined') return;
    CustomAutocomplete.mejorarTodos(document.body);
    CustomAutocomplete.observadorGlobal = new MutationObserver((mutaciones) => {
      for (const mut of mutaciones) {
        for (const nodo of mut.addedNodes) {
          if (nodo.nodeType !== 1) continue;
          if (nodo.tagName === 'INPUT' && nodo.hasAttribute('list')) {
            CustomAutocomplete.mejorarTodos(nodo.parentNode || document.body);
          } else if (nodo.querySelector && nodo.querySelector('input[list]')) {
            CustomAutocomplete.mejorarTodos(nodo);
          }
        }
      }
    });
    CustomAutocomplete.observadorGlobal.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}

CustomAutocomplete.instancias = new Set();
CustomAutocomplete.observadorGlobal = null;
