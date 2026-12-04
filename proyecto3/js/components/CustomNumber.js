// Control numérico personalizado (CustomNumber)
//
// Mejora progresivamente los <input type="number"> nativos: oculta los spinners
// del navegador y agrega dos flechas propias estilizadas con los tokens del
// tema. Mantiene el <input> original como fuente de verdad (valor, min, max,
// step y eventos) y respeta los estados disabled/readonly.
class CustomNumber {
  constructor(input) {
    this.input = input;
    this.raiz = null;
    this.arriba = null;
    this.abajo = null;
    this.observador = null;
  }

  // Envuelve el input y monta las dos flechas.
  crear() {
    if (!this.input || this.input.dataset.numeroPersonalizado === '1') return null;
    this.input.dataset.numeroPersonalizado = '1';

    this.raiz = Dom.crear('span', { clase: 'numero-personalizado' });
    this.input.parentNode.insertBefore(this.raiz, this.input);
    this.raiz.appendChild(this.input);

    this.arriba = this.crearBoton('subir', 'Aumentar', ['M6 15l6-6 6 6']);
    this.abajo = this.crearBoton('bajar', 'Disminuir', ['M6 9l6 6 6-6']);

    const flechas = Dom.crear('span', {
      clase: 'numero-personalizado__flechas',
      hijos: [this.arriba, this.abajo]
    });
    this.raiz.appendChild(flechas);

    this.sincronizar();
    this.configurarEventos();
    return this.raiz;
  }

  // Crea una flecha con su icono.
  crearBoton(accion, etiqueta, trazos) {
    return Dom.crear('button', {
      clase: 'numero-personalizado__boton',
      atributos: { type: 'button', 'aria-label': etiqueta, tabindex: '-1' },
      datos: { accion },
      hijos: [Dom.svg(trazos, { tamano: 12 })],
      eventos: {
        click: (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.paso(accion === 'subir' ? 1 : -1);
        }
      }
    });
  }

  // Sube o baja un paso y avisa a los oyentes del input.
  paso(direccion) {
    if (this.input.disabled || this.input.readOnly) return;
    const anterior = this.input.value;
    if (direccion > 0) this.input.stepUp();
    else this.input.stepDown();
    if (this.input.value !== anterior) {
      this.input.dispatchEvent(new Event('input', { bubbles: true }));
      this.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    this.sincronizar();
  }

  // Actualiza el estado de las flechas según los límites.
  sincronizar() {
    if (!this.arriba || !this.abajo) return;
    const deshabilitado = this.input.disabled || this.input.readOnly;
    const valor = this.input.value === '' ? null : Number(this.input.value);
    const min = this.input.min === '' ? null : Number(this.input.min);
    const max = this.input.max === '' ? null : Number(this.input.max);
    const enMinimo = valor !== null && min !== null && valor <= min;
    const enMaximo = valor !== null && max !== null && valor >= max;

    this.arriba.disabled = deshabilitado || enMaximo;
    this.abajo.disabled = deshabilitado || enMinimo;
    this.raiz.classList.toggle('numero-personalizado--deshabilitado', deshabilitado);
  }

  configurarEventos() {
    const alCambiar = () => this.sincronizar();
    this.input.addEventListener('input', alCambiar);
    this.input.addEventListener('change', alCambiar);

    this.observador = new MutationObserver(() => this.sincronizar());
    this.observador.observe(this.input, {
      attributes: true,
      attributeFilter: ['min', 'max', 'step', 'disabled', 'readonly', 'value']
    });
  }

  static mejorarTodos(raiz = document) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return;
    raiz
      .querySelectorAll('input[type="number"]:not([data-numero-personalizado="1"])')
      .forEach((inp) => {
        const instancia = new CustomNumber(inp);
        instancia.crear();
        CustomNumber.instancias.add(instancia);
      });
  }

  static iniciarObservador() {
    if (CustomNumber.observadorGlobal || typeof document === 'undefined') return;
    CustomNumber.mejorarTodos(document.body);
    CustomNumber.observadorGlobal = new MutationObserver((mutaciones) => {
      for (const mut of mutaciones) {
        for (const nodo of mut.addedNodes) {
          if (nodo.nodeType !== 1) continue;
          if (nodo.tagName === 'INPUT' && nodo.type === 'number') {
            CustomNumber.mejorarTodos(nodo.parentNode || document.body);
          } else if (nodo.querySelector && nodo.querySelector('input[type="number"]')) {
            CustomNumber.mejorarTodos(nodo);
          }
        }
      }
    });
    CustomNumber.observadorGlobal.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}

CustomNumber.instancias = new Set();
CustomNumber.observadorGlobal = null;
