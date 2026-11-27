// src/services/devolucionesCompras/devolucionesComprasService.js
import { apiUrl } from '../../config/api.js';
const API_URL = apiUrl('devolucionesCompras');

/**
 * Obtiene el último número de devolución de compras (IdDevolucion) y el siguiente formateado
 * @returns {Promise<Object>} { success, ultimoNumero, siguienteNumeroFormateado, ... }
 */
export async function obtenerUltimoNumeroDevolucion() {
  try {
    const res = await fetch(`${API_URL}/ApiGetUltimoNumeroDevolucion.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error("Error al obtener último número de devolución de compras:", err);
    return {
      success: false,
      ultimoNumero: 0,
      siguienteNumeroFormateado: "DEV-000001",
    };
  }
}

/**
 * Obtiene el detalle de una compra (productos) para devolución
 * @param {number} idCompra - ID de la compra (IdEncabCompra)
 * @returns {Promise<Object>} { success, detalle, total }
 */
export async function getDetalleCompra(idCompra) {
  try {
    const res = await fetch(`${API_URL}/ApiGetDetalleFactura.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idCompra }),
    });
    if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error("Error al obtener detalle de compra:", err);
    throw err;
  }
}

/**
 * Guarda una devolución de compra (actualiza compra y detalles)
 * @param {Object} datosDevolucion - Datos de la devolución
 * @returns {Promise<Object>} { success, message, idDevolucion, numeroDevolucion, idCompra }
 */
export async function guardarDevolucionCompra(datosDevolucion) {
  try {
    const res = await fetch(`${API_URL}/ApiGuardarDevolucion.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datosDevolucion),
    });
    if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error("Error al guardar devolución de compra:", err);
    throw err;
  }
}

/**
 * Obtiene los datos de una devolución de compra existente (para editar)
 * @param {number} idCompra - ID de la compra (IdEncabCompra)
 * @returns {Promise<Object>} { success, encabezado, detalle, totales }
 */
export async function getDevolucionCompraEspecifica(idCompra) {
  try {
    const res = await fetch(`${API_URL}/ApiGetDevolucionEspecifica.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idCompra }),
    });
    if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error("Error al obtener devolución de compra específica:", err);
    throw err;
  }
}

/**
 * Busca devoluciones de compras (compras con IdDevolucion no nulo)
 * @param {Object} filtros - Filtros de búsqueda { filtroNumero, filtroProveedor, filtroFecha, filtroEstado }
 * @returns {Promise<Object>} { success, devoluciones, total, filtrosAplicados }
 */
export async function buscarDevolucionesCompras(filtros = {}) {
  try {
    const res = await fetch(`${API_URL}/ApiBuscarDevoluciones.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(filtros),
    });
    if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error("Error al buscar devoluciones de compras:", err);
    throw err;
  }
}

/**
 * Obtiene las compras de un proveedor específico.
 * Incluye todas, incluso las que ya tienen devolución, con indicador 'tieneDevolucion'.
 * @param {number} idProveedor - ID del proveedor
 * @returns {Promise<Object>} { success, compras, total, proveedor }
 */
export async function getComprasProveedor(idProveedor) {
  try {
    const res = await fetch(`${API_URL}/ApiGetFacturasCliente.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idProveedor }),
    });

    if (!res.ok) {
      throw new Error(`Error HTTP: ${res.status}`);
    }

    const data = await res.json();
    return data;
  } catch (err) {
    console.error("Error al obtener compras del proveedor:", err);
    throw err;
  }
}

/**
 * Genera el PDF de una devolución de compra
 * @param {number} idCompra - ID de la compra (IdEncabCompra)
 * @returns {Promise<Blob>} Blob del PDF
 */
export async function generarPDFDevolucionCompra(idCompra) {
  try {
    const res = await fetch(`${API_URL}/ApiGenerarPDFDevolucion.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idCompra }),
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error("❌ Error respuesta API (compras):", errorText);
      throw new Error(`Error HTTP: ${res.status}`);
    }

    const pdfBlob = await res.blob();
    console.log("PDF Devolución de compra obtenido, tamaño:", pdfBlob.size);
    return pdfBlob;
  } catch (err) {
    console.error("Error en generarPDFDevolucionCompra:", err);
    throw err;
  }
}

/**
 * Valida los datos de una devolución de compra antes de guardar
 * @param {Object} datosDevolucion - Datos a validar
 * @returns {Object} { valido: boolean, errores: string[] }
 */
export function validarDevolucionCompra(datosDevolucion) {
  const errores = [];

  if (!datosDevolucion.idCompra || datosDevolucion.idCompra <= 0) {
    errores.push("ID de compra no válido");
  }

  if (!datosDevolucion.fechaDevolucion) {
    errores.push("Fecha de devolución requerida");
  }

  if (!datosDevolucion.detalles || datosDevolucion.detalles.length === 0) {
    errores.push("Debe incluir al menos un producto para devolución");
  } else {
    let hayTallos = false;

    datosDevolucion.detalles.forEach((detalle, index) => {
      const tallos = Number(detalle.tallosDevolucion) || 0;
      const flete = Number(detalle.flete) || 0;
      const fumigacion = Number(detalle.fumigacion) || 0;
      const otros = Number(detalle.otros) || 0;

      if (!detalle.idDetProducto || detalle.idDetProducto <= 0) {
        errores.push(`Producto ${index + 1}: ID de detalle no válido`);
      }
      if (tallos < 0) {
        errores.push(`Producto ${index + 1}: Cantidad de tallos no válida`);
      }
      if (flete < 0 || fumigacion < 0 || otros < 0) {
        errores.push(`Producto ${index + 1}: Flete, Fumigación y Otros no pueden ser negativos`);
      }
      if (
        detalle.tallosComprados !== undefined &&
        detalle.tallosComprados !== null &&
        tallos > Number(detalle.tallosComprados)
      ) {
        errores.push(
          `Producto ${index + 1}: los tallos a devolver no pueden exceder los comprados (${detalle.tallosComprados})`,
        );
      }
      if (tallos > 0) hayTallos = true;
    });

    // Igual que en Devoluciones Ventas: al menos una línea debe tener tallos.
    // Las demás líneas pueden llevar solo Flete / Fumigación / Otros.
    if (!hayTallos) {
      errores.push("Debe ingresar al menos un producto con tallos a devolver");
    }
  }

  return {
    valido: errores.length === 0,
    errores,
  };
}

/**
 * Calcula los totales de una devolución de compra.
 * El valor de la devolución suma: (tallos × precio) + Flete + Fumigación + Otros.
 * @param {Array} detalles - Array de detalles de productos
 * @returns {Object} { totalProductos, totalTallosDevolucion, totalFlete, totalFumigacion, totalOtros, valorDevolucion }
 */
export function calcularTotalesDevolucionCompra(detalles) {
  const totalProductos = detalles.length;
  const totalTallosDevolucion = detalles.reduce(
    (sum, det) => sum + (Number(det.tallosDevolucion) || 0),
    0,
  );

  let totalFlete = 0;
  let totalFumigacion = 0;
  let totalOtros = 0;

  const valorDevolucion = detalles.reduce((sum, det) => {
    const precio = Number(det.precioCompra) || 0;
    const tallos = Number(det.tallosDevolucion) || 0;
    const flete = Number(det.flete) || 0;
    const fumigacion = Number(det.fumigacion) || 0;
    const otros = Number(det.otros) || 0;

    totalFlete += flete;
    totalFumigacion += fumigacion;
    totalOtros += otros;

    return sum + precio * tallos + flete + fumigacion + otros;
  }, 0);

  return {
    totalProductos,
    totalTallosDevolucion,
    totalFlete: parseFloat(totalFlete.toFixed(2)),
    totalFumigacion: parseFloat(totalFumigacion.toFixed(2)),
    totalOtros: parseFloat(totalOtros.toFixed(2)),
    valorDevolucion: parseFloat(valorDevolucion.toFixed(2)),
  };
}

/**
 * Elimina una devolución de compra (anula los campos de devolución en encabezado y detalle)
 * @param {number} idDevolucion - ID de la devolución a eliminar
 * @returns {Promise<Object>} { success, message, idDevolucion, idCompra }
 */
export async function eliminarDevolucionCompra(idDevolucion) {
  try {
    const res = await fetch(`${API_URL}/ApiEliminarDevolucion.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idDevolucion }),
    });
    
    if (!res.ok) {
      throw new Error(`Error HTTP: ${res.status}`);
    }
    
    return await res.json();
  } catch (err) {
    console.error("Error al eliminar devolución de compra:", err);
    throw err;
  }
}