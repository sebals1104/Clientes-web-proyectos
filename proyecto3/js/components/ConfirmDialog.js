// Diálogo de confirmación (#60)
//
// Variante de Modal para acciones destructivas: explica el impacto concreto y
// ofrece cancelar (enfocado por defecto) o confirmar. Confirmar emite un
// CustomEvent 'confirmar' que burbujea. Los textos entran por textContent.
class ConfirmDialog extends Modal {
  constructor(contenedor, props = {}) {
    super(contenedor, Object.assign({
      titulo: 'Confirmar acción',
      confirmarTexto: 'Eliminar',
      cancelarTexto: 'Cancelar'
    }, props));
    this.detalle = null;
    this.acciones = null;
    this.cancelarBoton = null;
    this.confirmarBoton = null;
  }

  // Crea el modal y agrega el detalle del impacto y la barra de acciones.
  crear() {
    if (this.raiz) return this.raiz;
    const raiz = super.crear();

    this.detalle = document.createElement('p');
    this.detalle.className = 'modal__detalle';
    this.detalle.textContent = this.props.detalle || '';
    this.cuerpo.appendChild(this.detalle);

    this.acciones = document.createElement('div');
    this.acciones.className = 'modal__acciones';

    this.cancelarBoton = document.createElement('button');
    this.cancelarBoton.type = 'button';
    this.cancelarBoton.className = 'modal__accion modal__accion--cancelar';
    this.cancelarBoton.textContent = this.props.cancelarTexto || 'Cancelar';
    const alCancelar = () => this.cerrar();
    this.cancelarBoton.addEventListener('click', alCancelar);
    this.oyentes.push({ elemento: this.cancelarBoton, tipo: 'click', funcion: alCancelar });

    this.confirmarBoton = document.createElement('button');
    this.confirmarBoton.type = 'button';
    this.confirmarBoton.className = 'modal__accion modal__accion--peligro';
    this.confirmarBoton.textContent = this.props.confirmarTexto || 'Eliminar';
    const alConfirmar = () => this.confirmar();
    this.confirmarBoton.addEventListener('click', alConfirmar);
    this.oyentes.push({ elemento: this.confirmarBoton, tipo: 'click', funcion: alConfirmar });

    this.acciones.append(this.cancelarBoton, this.confirmarBoton);
    this.cuerpo.appendChild(this.acciones);
    return raiz;
  }

  // Emite el evento de confirmación, ejecuta el callback y cierra.
  // Si un oyente llama a preventDefault(), el diálogo permanece abierto.
  confirmar() {
    if (!this.raiz) return;
    const evento = new CustomEvent('confirmar', { bubbles: true, cancelable: true });
    this.raiz.dispatchEvent(evento);
    if (evento.defaultPrevented) return;
    if (typeof this.props.alConfirmar === 'function') this.props.alConfirmar();
    this.cerrar();
  }

  // Enfoca el botón cancelar, la acción no destructiva por defecto.
  enfocarInicial() {
    if (this.cancelarBoton) this.cancelarBoton.focus();
    else super.enfocarInicial();
  }
}
