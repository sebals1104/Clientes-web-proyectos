// Rendimiento de combustible (tanque a tanque) (#56)
//
// Algoritmo de rendimiento de combustible por el método «tanque a tanque»:
// Para cada carga llena: km recorridos desde la última carga llena anterior
// dividido entre la suma de litros de todas las cargas desde esa (incluyendo
// las cargas parciales intermedias y la propia carga llena).
//
// Reglas clave:
// 1. La primera carga llena no genera punto; sirve de línea base o ancla.
// 2. Las cargas parciales no generan punto propio, pero sus litros se suman a la
//    siguiente carga llena.
// 3. Sin dos cargas llenas o si los litros son 0 se muestra guion («—»), nunca
//    infinito ni NaN.
// 4. El redondeo a 2 decimales se aplica únicamente al mostrar o formatear.
const Rendimiento = {
  // Ordena las cargas cronológicamente por odómetro ascendente (y fecha ante empate).
  ordenarCronologico(cargas) {
    return (cargas || []).slice().sort((a, b) => {
      const odoA = Number(a.odometer) || 0;
      const odoB = Number(b.odometer) || 0;
      if (odoA !== odoB) return odoA - odoB;
      const fechaA = new Date(a.date || 0).getTime();
      const fechaB = new Date(b.date || 0).getTime();
      if (fechaA !== fechaB) return fechaA - fechaB;
      return (a.id || 0) - (b.id || 0);
    });
  },

  // Calcula la lista de puntos de rendimiento generados por cargas llenas sucesivas.
  // Devuelve un arreglo con cada punto calculado.
  calcularPuntos(cargas) {
    const ordenadas = Rendimiento.ordenarCronologico(cargas);
    const puntos = [];

    let anclaLlena = null;
    let litrosAcumulados = 0;

    for (const carga of ordenadas) {
      const litrosCarga = Number(carga.liters) || 0;
      const esLlena = Boolean(carga.fullTank);

      if (anclaLlena === null) {
        // La primera carga llena se convierte en el ancla de partida.
        // Las parciales previas a la primera llena no pueden medirse con certeza.
        if (esLlena) {
          anclaLlena = carga;
          litrosAcumulados = 0;
        }
      } else {
        if (!esLlena) {
          // Las cargas parciales acumulan litros pero no generan punto propio.
          litrosAcumulados += litrosCarga;
        } else {
          // Carga llena posterior: calculamos el rendimiento del tramo.
          const litrosTotalesTramo = litrosAcumulados + litrosCarga;
          const odoActual = Number(carga.odometer) || 0;
          const odoAnterior = Number(anclaLlena.odometer) || 0;
          const distanciaKm = Math.max(0, odoActual - odoAnterior);

          let kmPorLitro = null;
          let litrosPor100Km = null;

          if (litrosTotalesTramo > 0 && distanciaKm > 0) {
            kmPorLitro = distanciaKm / litrosTotalesTramo;
            litrosPor100Km = (litrosTotalesTramo / distanciaKm) * 100;
          }

          puntos.push({
            cargaId: carga.id,
            cargaAnteriorId: anclaLlena.id,
            fecha: carga.date,
            odometro: odoActual,
            odometroAnterior: odoAnterior,
            distanciaKm,
            litros: litrosTotalesTramo,
            kmPorLitro,
            litrosPor100Km,
            esValido: kmPorLitro !== null && Number.isFinite(kmPorLitro)
          });

          // Esta carga llena pasa a ser la nueva ancla para el siguiente tramo.
          anclaLlena = carga;
          litrosAcumulados = 0;
        }
      }
    }

    return puntos;
  },

  // Calcula el rendimiento global promedio (km totales / litros totales entre la primera y última llena).
  // Devuelve un número finito, o null si no hay al menos dos cargas llenas válidas.
  calcularPromedio(cargas) {
    const puntos = Rendimiento.calcularPuntos(cargas).filter(p => p.esValido);
    if (puntos.length === 0) return null;

    let distanciaTotal = 0;
    let litrosTotales = 0;

    for (const p of puntos) {
      distanciaTotal += p.distanciaKm;
      litrosTotales += p.litros;
    }

    if (litrosTotales <= 0 || distanciaTotal <= 0) return null;
    const resultado = distanciaTotal / litrosTotales;
    return Number.isFinite(resultado) ? resultado : null;
  },

  // Devuelve el último punto de rendimiento calculado, o null si no existe.
  ultimoRendimiento(cargas) {
    const puntos = Rendimiento.calcularPuntos(cargas).filter(p => p.esValido);
    return puntos.length > 0 ? puntos[puntos.length - 1] : null;
  },

  // Resumen completo con promedio, último valor, totales de tramos y lista de puntos.
  resumen(cargas) {
    const puntos = Rendimiento.calcularPuntos(cargas);
    const puntosValidos = puntos.filter(p => p.esValido);
    const promedioKmL = Rendimiento.calcularPromedio(cargas);
    const ultimo = puntosValidos.length > 0 ? puntosValidos[puntosValidos.length - 1] : null;

    const totalKm = puntosValidos.reduce((s, p) => s + p.distanciaKm, 0);
    const totalLitros = puntosValidos.reduce((s, p) => s + p.litros, 0);
    const promedioL100Km = (totalKm > 0 && totalLitros > 0)
      ? (totalLitros / totalKm) * 100
      : null;

    return {
      promedioKmL,
      promedioL100Km,
      totalKm,
      totalLitros,
      puntos,
      ultimo
    };
  },

  // Convierte km/l a la unidad deseada según preferencias ('km/l', 'l/100km', o 'mpg').
  convertir(valorKmL, unidad) {
    if (valorKmL == null || !Number.isFinite(valorKmL) || valorKmL <= 0) return null;
    const u = String(unidad || 'km/l').toLowerCase();
    if (u === 'l/100km' || u === 'l/100') {
      return (100 / valorKmL);
    }
    if (u === 'mpg') {
      // 1 milla = 1.609344 km; 1 galón US = 3.785411784 litros
      // mpg = (km / 1.609344) / (litros / 3.785411784) = km/l * (3.785411784 / 1.609344) ≈ km/l * 2.35214583
      return valorKmL * (3.785411784 / 1.609344);
    }
    return valorKmL;
  },

  // Formatea un valor numérico de rendimiento. Si no es válido, devuelve guion («—»).
  // Aplica redondeo a 2 decimales solo aquí, al momento de la presentación.
  formatear(valor, unidad = 'km/l') {
    if (valor == null || !Number.isFinite(valor) || valor <= 0) {
      return '—';
    }

    const valorConvertido = Rendimiento.convertir(valor, unidad);
    if (valorConvertido == null || !Number.isFinite(valorConvertido) || valorConvertido <= 0) {
      return '—';
    }

    const numero = new Intl.NumberFormat('es', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(valorConvertido);

    return unidad ? (numero + ' ' + unidad) : numero;
  },

  // Prepara los datos para representar en un gráfico de líneas (Chart.js).
  datosGrafico(cargas, unidad = 'km/l') {
    const puntos = Rendimiento.calcularPuntos(cargas).filter(p => p.esValido);
    const etiquetas = [];
    const valores = [];

    for (const p of puntos) {
      const fecha = Dinero.formatearFecha ? Dinero.formatearFecha(p.fecha) : p.fecha;
      etiquetas.push(fecha);
      const val = Rendimiento.convertir(p.kmPorLitro, unidad);
      valores.push(val != null ? Math.round((val + Number.EPSILON) * 100) / 100 : null);
    }

    return {
      labels: etiquetas,
      datasets: [
        {
          label: 'Rendimiento (' + unidad + ')',
          data: valores,
          tension: 0.2
        }
      ]
    };
  }
};

// Alias en inglés para interoperabilidad
const FuelEfficiency = Rendimiento;
