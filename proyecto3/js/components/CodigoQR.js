// Código QR (componente reutilizable)
//
// Dibuja un QR en un <canvas> con el generador vendorizado `qrcode`. Pinta los
// módulos uno a uno, sin innerHTML, y expone `crear()`/`destruir()` como el
// resto de los componentes.
class CodigoQR {
  constructor(contenedor, props = {}) {
    this.contenedor = contenedor;
    this.props = props || {};
    this.raiz = null;
  }

  // Crea el canvas con el QR; devuelve null si falta texto o generador.
  crear() {
    const texto = String(this.props.texto || '').trim();
    if (!texto || typeof qrcode !== 'function') return null;
    const escalaLadrillo = this.props.escala || 8;
    const margen = this.props.margen == null ? 4 : this.props.margen;
    const qr = qrcode(0, this.props.nivel || 'M');
    qr.addData(texto);
    qr.make();

    const modulos = qr.getModuleCount();
    const lado = (modulos + margen * 2) * escalaLadrillo;
    const canvas = document.createElement('canvas');
    canvas.className = this.props.clase || 'codigo-qr';
    canvas.width = lado;
    canvas.height = lado;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', this.props.etiqueta || 'Código QR con la dirección de la aplicación');

    const contexto = canvas.getContext('2d');
    if (!contexto) return null;
    contexto.fillStyle = '#FFFFFF';
    contexto.fillRect(0, 0, lado, lado);
    contexto.fillStyle = '#000000';
    for (let fila = 0; fila < modulos; fila += 1) {
      for (let columna = 0; columna < modulos; columna += 1) {
        if (qr.isDark(fila, columna)) {
          contexto.fillRect((columna + margen) * escalaLadrillo, (fila + margen) * escalaLadrillo, escalaLadrillo, escalaLadrillo);
        }
      }
    }

    if (this.contenedor) this.contenedor.appendChild(canvas);
    this.raiz = canvas;
    return canvas;
  }

  // Saca el canvas del DOM y libera la referencia.
  destruir() {
    if (this.raiz && this.raiz.parentNode) this.raiz.parentNode.removeChild(this.raiz);
    this.raiz = null;
  }
}
