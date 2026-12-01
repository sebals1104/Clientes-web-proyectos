// Utilidades de DOM y escape de texto (#59)
//
// Helpers para construir elementos con nodos reales en lugar de cadenas de
// HTML. Todo texto del usuario pasa por textContent o por escape(); las
// utilidades nunca interpretan marcado.

const Dom = {
  // Escapa los cinco caracteres peligrosos de HTML y devuelve texto seguro.
  escape(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  // Crea un elemento con clase, texto, atributos, dataset, hijos y eventos.
  crear(etiqueta, opciones = {}) {
    const elemento = document.createElement(etiqueta);

    if (opciones.clase !== undefined && opciones.clase !== null) {
      elemento.className = Array.isArray(opciones.clase)
        ? opciones.clase.join(' ')
        : String(opciones.clase);
    }

    if (opciones.atributos) Dom.attr(elemento, opciones.atributos);

    if (opciones.datos) {
      Object.entries(opciones.datos).forEach(([clave, valor]) => {
        if (valor === null || valor === undefined) return;
        elemento.dataset[clave] = String(valor);
      });
    }

    if (opciones.texto !== undefined && opciones.texto !== null) {
      elemento.textContent = String(opciones.texto);
    }

    if (Array.isArray(opciones.hijos)) {
      opciones.hijos.forEach(hijo => {
        if (hijo) elemento.appendChild(hijo);
      });
    }

    if (opciones.eventos) {
      Object.entries(opciones.eventos).forEach(([tipo, funcion]) => {
        if (typeof funcion === 'function') elemento.addEventListener(tipo, funcion);
      });
    }

    return elemento;
  },

  // Crea un nodo de texto a partir de cualquier valor.
  texto(texto) {
    return document.createTextNode(String(texto === null || texto === undefined ? '' : texto));
  },

  // Crea un icono SVG de 24 x 24 con los trazos indicados.
  svg(trazos, opciones = {}) {
    const ns = 'http://www.w3.org/2000/svg';
    const tamano = opciones.tamano || 24;
    const icono = document.createElementNS(ns, 'svg');

    icono.setAttribute('viewBox', '0 0 24 24');
    icono.setAttribute('width', String(tamano));
    icono.setAttribute('height', String(tamano));
    icono.setAttribute('fill', 'none');
    icono.setAttribute('stroke', 'currentColor');
    icono.setAttribute('stroke-width', '2');
    icono.setAttribute('stroke-linecap', 'round');
    icono.setAttribute('stroke-linejoin', 'round');
    icono.setAttribute('aria-hidden', 'true');

    if (opciones.clase) icono.setAttribute('class', String(opciones.clase));

    if (opciones.titulo) {
      const titulo = document.createElementNS(ns, 'title');
      titulo.textContent = String(opciones.titulo);
      icono.appendChild(titulo);
    }

    (trazos || []).forEach(d => {
      const trazo = document.createElementNS(ns, 'path');
      trazo.setAttribute('d', String(d));
      icono.appendChild(trazo);
    });

    return icono;
  },

  // Quita todos los hijos de un elemento.
  limpiar(elemento) {
    if (elemento) elemento.replaceChildren();
  },

  // Aplica atributos a un elemento, ignorando los valores nulos.
  attr(elemento, atributos) {
    if (!elemento || !atributos) return elemento;
    Object.entries(atributos).forEach(([clave, valor]) => {
      if (valor === null || valor === undefined) return;
      elemento.setAttribute(clave, String(valor));
    });
    return elemento;
  }
};
