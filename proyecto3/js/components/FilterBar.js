// Barra de filtros reutilizable (#62)
//
// Filtros por texto libre, rango de fechas y selectores de opciones. Cada
// cambio emite un CustomEvent 'cambio' que burbujea con los criterios
// actuales; el texto espera un breve debounce y las fechas y los selectores
// se emiten al instante. Los textos se insertan con textContent.
class FilterBar {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = Object.assign({
      textoEtiqueta: 'Buscar',
      textoPlaceholder: 'Buscar…',
      desdeEtiqueta: 'Desde',
      hastaEtiqueta: 'Hasta',
      filtros: [],
      espera: 300
    }, props);
    this.idBase = 'filtros-' + (FilterBar.contador++);
    this.raiz = null;
    this.elementos = {};            // { texto, desde, hasta }
    this.selects = {};              // nombre del filtro -> select
    this.oyentes = [];              // { elemento, tipo, funcion }
    this.temporizador = null;
    this.destruido = false;
  }

  // Crea la barra con el texto, el rango de fechas y un selector por filtro.
  crear() {
    const raiz = document.createElement('div');
    raiz.className = 'filtros';
    raiz.setAttribute('role', 'search');
    raiz.setAttribute('aria-label', 'Filtros');

    raiz.appendChild(this.crearTexto());
    raiz.appendChild(this.crearFecha('desde', this.props.desdeEtiqueta));
    raiz.appendChild(this.crearFecha('hasta', this.props.hastaEtiqueta));
    this.listaFiltros().forEach((filtro, indice) => raiz.appendChild(this.crearSelect(filtro, indice)));

    this.raiz = raiz;
    this.contenedor.appendChild(raiz);
    this.configurarEventos();
    return raiz;
  }

  // Crea el campo de texto con su etiqueta visible.
  crearTexto() {
    const campo = document.createElement('div');
    campo.className = 'filtros__campo';

    const id = this.idBase + '-texto';
    const etiqueta = document.createElement('label');
    etiqueta.className = 'filtros__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = this.props.textoEtiqueta;

    const control = document.createElement('input');
    control.type = 'search';
    control.id = id;
    control.className = 'filtros__control';
    control.placeholder = this.props.textoPlaceholder;

    campo.append(etiqueta, control);
    this.elementos.texto = control;
    return campo;
  }

  // Crea un campo de fecha con su etiqueta («Desde» o «Hasta»).
  crearFecha(clave, texto) {
    const campo = document.createElement('div');
    campo.className = 'filtros__campo';

    const id = this.idBase + '-' + clave;
    const etiqueta = document.createElement('label');
    etiqueta.className = 'filtros__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = texto;

    const control = document.createElement('input');
    control.type = 'date';
    control.id = id;
    control.className = 'filtros__control';

    campo.append(etiqueta, control);
    this.elementos[clave] = control;
    return campo;
  }

  // Crea el selector de un filtro con sus opciones y la opción «todos».
  crearSelect(filtro, indice) {
    const campo = document.createElement('div');
    campo.className = 'filtros__campo';

    const id = this.idBase + '-select-' + indice;
    const etiqueta = document.createElement('label');
    etiqueta.className = 'filtros__etiqueta';
    etiqueta.setAttribute('for', id);
    etiqueta.textContent = filtro.etiqueta || filtro.nombre;

    const control = document.createElement('select');
    control.id = id;
    control.className = 'filtros__control';

    if (filtro.todosTexto) {
      const todos = document.createElement('option');
      todos.value = '';
      todos.textContent = filtro.todosTexto;
      control.appendChild(todos);
    }
    (filtro.opciones || []).forEach(opcion => {
      const item = document.createElement('option');
      item.value = opcion.valor;
      item.textContent = opcion.etiqueta;
      control.appendChild(item);
    });
    if (filtro.valor != null && filtro.valor !== '') control.value = String(filtro.valor);

    campo.append(etiqueta, control);
    this.selects[filtro.nombre] = control;
    return campo;
  }

  // Devuelve la lista de filtros declarados, siempre como arreglo.
  listaFiltros() {
    return Array.isArray(this.props.filtros) ? this.props.filtros : [];
  }

  // Devuelve los criterios actuales: texto, fechas y cada selector.
  valores() {
    const selects = {};
    Object.keys(this.selects).forEach(nombre => {
      selects[nombre] = this.selects[nombre].value || '';
    });
    return {
      texto: this.elementos.texto ? this.elementos.texto.value : '',
      desde: this.elementos.desde ? this.elementos.desde.value : '',
      hasta: this.elementos.hasta ? this.elementos.hasta.value : '',
      selects
    };
  }

  // Registra los cambios de texto (con espera), fechas y selectores.
  configurarEventos() {
    const alTexto = () => {
      if (this.temporizador) clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => {
        this.temporizador = null;
        this.emitir();
      }, this.props.espera);
    };
    this.escuchar(this.elementos.texto, 'input', alTexto);
    this.escuchar(this.elementos.desde, 'change', () => this.emitir());
    this.escuchar(this.elementos.hasta, 'change', () => this.emitir());
    Object.keys(this.selects).forEach(nombre => {
      this.escuchar(this.selects[nombre], 'change', () => this.emitir());
    });
  }

  // Emite 'cambio' con los criterios actuales.
  emitir() {
    if (!this.raiz || this.destruido) return;
    this.raiz.dispatchEvent(new CustomEvent('cambio', { bubbles: true, detail: this.valores() }));
  }

  // Registra un listener y lo guarda para quitarlo al destruir.
  escuchar(elemento, tipo, funcion) {
    elemento.addEventListener(tipo, funcion);
    this.oyentes.push({ elemento, tipo, funcion });
  }

  // Vacía todos los campos y emite 'cambio' con los criterios vacíos.
  limpiar() {
    if (!this.raiz || this.destruido) return;
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
    this.elementos.texto.value = '';
    this.elementos.desde.value = '';
    this.elementos.hasta.value = '';
    Object.keys(this.selects).forEach(nombre => {
      this.selects[nombre].value = '';
    });
    this.emitir();
  }

  // Cancela el temporizador, quita los listeners y saca la raíz del DOM.
  destruir() {
    this.destruido = true;
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
    this.oyentes.forEach(o => o.elemento.removeEventListener(o.tipo, o.funcion));
    this.oyentes = [];
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
    this.elementos = {};
    this.selects = {};
  }
}

// Contador para generar ids únicos por instancia.
FilterBar.contador = 1;
