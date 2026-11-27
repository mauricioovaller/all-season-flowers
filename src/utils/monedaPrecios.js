// src/utils/monedaPrecios.js
// ─────────────────────────────────────────────────────────────────────────────
// Aviso de concordancia entre la moneda del ENCABEZADO y la MAGNITUD de los
// precios del DETALLE (pedidos y compras).
//
//   - No es una validación bloqueante: solo devuelve datos para que la pantalla
//     muestre una alerta y el usuario decida si continúa.
//   - Es multicliente: no depende de IdMoneda, del cliente ni de la base de
//     datos. Clasifica la moneda por su nombre y usa umbrales genéricos, así
//     que funciona igual para Flagracol, AllSeason o cualquier cliente futuro.
//
// Casos reales que motivaron este aviso:
//   - Factura 2663 (Flagracol): pedido en USD 142 registrado como "Peso
//     Colombiano" → el estado de cuenta lo mostró como USD 0,047.
//   - Compras en COP con precios de dólar (0,13 / 0,14) y compras en USD con
//     precios de peso (250 / 490).
// ─────────────────────────────────────────────────────────────────────────────

/** Precio ≥ a este valor en una moneda "fuerte" (USD, EUR…) parece estar en pesos. */
export const UMBRAL_PRECIO_ALTO = 50;

/** Precio < a este valor en una moneda "peso" (COP…) parece estar en dólares. */
export const UMBRAL_PRECIO_BAJO = 10;

/** Máximo de líneas que se listan en la alerta (para no llenar la pantalla). */
export const MAX_LINEAS_MOSTRADAS = 8;

export const TIPO_MONEDA = {
    PESO: "PESO", // pesos (COP, MXN, ...): los precios unitarios son cientos/miles
    FUERTE: "FUERTE", // dólar, euro...: los precios unitarios son centavos/unidades
    DESCONOCIDA: "DESCONOCIDA", // no se reconoce el nombre: se usa la regla genérica
};

export const MOTIVO = {
    PRECIOS_ALTOS_EN_MONEDA_FUERTE: "PRECIOS_ALTOS_EN_MONEDA_FUERTE",
    PRECIOS_BAJOS_EN_MONEDA_PESO: "PRECIOS_BAJOS_EN_MONEDA_PESO",
    PRECIOS_MEZCLADOS: "PRECIOS_MEZCLADOS",
};

/** Etiqueta corta de cada motivo (se usa en el reporte de inconsistencias). */
export const ETIQUETA_MOTIVO = {
    [MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE]: "Precios altos para la moneda",
    [MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO]: "Precios bajos para la moneda",
    [MOTIVO.PRECIOS_MEZCLADOS]: "Precios mezclados (dos escalas)",
};

/**
 * Convierte un precio (string del formulario o número) a número.
 * Acepta coma decimal ("0,15"), igual que los módulos de pedidos/compras.
 * @param {string|number|null|undefined} valor
 * @returns {number} NaN si no es un número válido
 */
export function aNumero(valor) {
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : NaN;
    if (valor === null || valor === undefined) return NaN;
    const limpio = String(valor).trim().replace(/\s/g, "").replace(",", ".");
    if (limpio === "") return NaN;
    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : NaN;
}

/**
 * Clasifica una moneda por su nombre. No usa el IdMoneda para no depender de
 * cómo estén numeradas las monedas en cada base de datos.
 * @param {string} nombreMoneda - Ej: "Dólar Americano (USD)", "Peso Colombiano (COP)"
 * @returns {"PESO"|"FUERTE"|"DESCONOCIDA"}
 */
export function clasificarMoneda(nombreMoneda) {
    const nombre = String(nombreMoneda ?? "").toLowerCase().trim();
    if (!nombre) return TIPO_MONEDA.DESCONOCIDA;
    if (/peso/.test(nombre) || /colombian/.test(nombre) || /\bcop\b/.test(nombre)) {
        return TIPO_MONEDA.PESO;
    }
    if (/d[oó]lar/.test(nombre) || /\busd\b/.test(nombre) || /euro/.test(nombre) || /\beur\b/.test(nombre)) {
        return TIPO_MONEDA.FUERTE;
    }
    return TIPO_MONEDA.DESCONOCIDA;
}

/** Formatea un número para mostrarlo en la alerta (es-CO). */
export function formatearPrecio(valor) {
    const numero = aNumero(valor);
    if (!Number.isFinite(numero)) return String(valor ?? "");
    return new Intl.NumberFormat("es-CO", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 4,
    }).format(numero);
}

function escaparHtml(texto) {
    return String(texto ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/**
 * Extrae los precios del detalle (empaques → líneas) en el formato que espera
 * `analizarConcordanciaMoneda`. Sirve para pedidos (precioVenta), compras
 * (precioCompra) y ventas comisión (precioVenta dentro de `productos`).
 * @param {Array} empaques - [{ items: [{ descripcion, esBouquet, precioVenta... }] }]
 * @param {string} campoPrecio - "precioVenta" | "precioCompra"
 * @param {string} [campoItems] - Nombre del arreglo de líneas dentro del empaque
 *   ("items" en pedidos/compras, "productos" en ventas comisión)
 * @returns {Array<{precio: *, ubicacion: string}>}
 */
export function extraerPreciosDeEmpaques(empaques, campoPrecio = "precioVenta", campoItems = "items") {
    const lista = [];
    (Array.isArray(empaques) ? empaques : []).forEach((empaque, indiceEmpaque) => {
        const items = empaque?.[campoItems] || [];
        items.forEach((item, indiceItem) => {
            const tipo = item?.esBouquet ? "Bouquet" : "Producto";
            const descripcion = String(item?.descripcion ?? "").trim();
            lista.push({
                precio: item?.[campoPrecio],
                ubicacion: `Empaque ${indiceEmpaque + 1} · ${tipo} ${indiceItem + 1}${descripcion ? ` (${descripcion})` : ""}`,
            });
        });
    });
    return lista;
}

/**
 * Evalúa los motivos del aviso a partir de los conteos por escala de precio.
 * Es la regla ÚNICA que comparten el aviso en pantalla y el reporte de
 * inconsistencias, para que nunca digan cosas distintas.
 *
 * @param {Object} opciones
 * @param {"PESO"|"FUERTE"|"DESCONOCIDA"} opciones.tipo - Tipo de moneda
 * @param {number} opciones.nBajos - Líneas con precio < UMBRAL_PRECIO_BAJO
 * @param {number} opciones.nAltos - Líneas con precio >= UMBRAL_PRECIO_ALTO
 * @returns {string[]} Lista de MOTIVO (vacía si no hay nada que advertir)
 */
export function evaluarMotivos({ tipo, nBajos = 0, nAltos = 0 } = {}) {
    const motivos = [];
    if (tipo === TIPO_MONEDA.FUERTE && nAltos > 0) {
        motivos.push(MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE);
    }
    if (tipo === TIPO_MONEDA.PESO && nBajos > 0) {
        motivos.push(MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO);
    }
    // Regla independiente de la moneda: dos escalas en el mismo documento.
    if (nBajos > 0 && nAltos > 0) {
        motivos.push(MOTIVO.PRECIOS_MEZCLADOS);
    }
    return motivos;
}

/**
 * Construye el texto (HTML) explicativo de un aviso a partir de sus motivos.
 * @param {Object} opciones
 * @param {string[]} opciones.motivos
 * @param {string} opciones.moneda - Nombre de la moneda
 * @param {string} [opciones.contexto] - "pedido" | "compra"
 * @param {number} [opciones.nBajos]
 * @param {number} [opciones.nAltos]
 * @returns {string}
 */
export function construirMensajeMonedaPrecios({
    motivos = [],
    moneda = "",
    contexto = "",
    nBajos = 0,
    nAltos = 0,
} = {}) {
    const contextoTexto =
        contexto === "compra" ? "esta compra" : contexto === "pedido" ? "este pedido" : "este documento";
    const monedaHtml = `<strong>${escaparHtml(moneda)}</strong>`;
    const parrafos = [];

    if (motivos.includes(MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE)) {
        parrafos.push(
            `La moneda seleccionada en ${contextoTexto} es ${monedaHtml} y ` +
            `${nAltos} precio${nAltos === 1 ? "" : "s"} del detalle ${nAltos === 1 ? "tiene" : "tienen"} un valor alto ` +
            `(≥ ${UMBRAL_PRECIO_ALTO}). En una moneda como el dólar o el euro los precios unitarios ` +
            `suelen ir con decimales (por ejemplo 0,15 · 0,25 · 1,50 · 5,40); un valor como 350 o 1.500 ` +
            `normalmente indica que se digitó en pesos.`,
        );
    }

    if (motivos.includes(MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO)) {
        parrafos.push(
            `La moneda seleccionada en ${contextoTexto} es ${monedaHtml} y ` +
            `${nBajos} precio${nBajos === 1 ? "" : "s"} del detalle ${nBajos === 1 ? "tiene" : "tienen"} un valor muy bajo ` +
            `(< ${UMBRAL_PRECIO_BAJO}). En una moneda como el peso los precios unitarios suelen estar ` +
            `en cientos o miles (por ejemplo 300 · 1.500 · 3.500); un valor como 0,15 normalmente indica ` +
            `que se digitó en dólares.`,
        );
    }

    if (motivos.includes(MOTIVO.PRECIOS_MEZCLADOS)) {
        parrafos.push(
            `Además, ${contextoTexto} mezcla precios de dos escalas distintas en el mismo detalle: ` +
            `${nBajos} línea${nBajos === 1 ? "" : "s"} por debajo de ${UMBRAL_PRECIO_BAJO} y ` +
            `${nAltos} línea${nAltos === 1 ? "" : "s"} desde ${UMBRAL_PRECIO_ALTO}. ` +
            `Todas las líneas deberían estar en la misma moneda.`,
        );
    }

    return parrafos.join(" ");
}

/**
 * Analiza un documento a partir de CONTEOS por escala (sin las líneas).
 * Se usa en el reporte de inconsistencias, donde el backend ya cuenta las
 * líneas de cada banda para no enviar todo el detalle al navegador.
 *
 * @param {Object} opciones
 * @param {string} opciones.monedaNombre
 * @param {number} [opciones.totalLineas]
 * @param {number} [opciones.nBajos]
 * @param {number} [opciones.nAltos]
 * @param {string} [opciones.contexto]
 * @returns {{alerta: boolean, tipo: string, motivo: string|null, motivos: string[],
 *            moneda: string, mensaje: string, etiquetas: string[],
 *            nBajos: number, nAltos: number, totalLineas: number}}
 */
export function analizarResumenMoneda({
    monedaNombre,
    totalLineas = 0,
    nBajos = 0,
    nAltos = 0,
    contexto = "",
} = {}) {
    const moneda = String(monedaNombre ?? "").trim();
    const tipo = clasificarMoneda(moneda);
    const motivos = evaluarMotivos({ tipo, nBajos, nAltos });

    return {
        alerta: motivos.length > 0,
        tipo,
        motivo: motivos[0] || null,
        motivos,
        moneda,
        mensaje: motivos.length
            ? construirMensajeMonedaPrecios({ motivos, moneda, contexto, nBajos, nAltos })
            : "",
        etiquetas: motivos.map((motivo) => ETIQUETA_MOTIVO[motivo] || motivo),
        nBajos,
        nAltos,
        totalLineas,
    };
}

/**
 * Analiza si los precios del detalle concuerdan con la moneda del encabezado.
 *
 * Reglas (no bloqueantes):
 *  - Moneda "fuerte" (dólar/euro): alerta si algún precio ≥ UMBRAL_PRECIO_ALTO.
 *  - Moneda "peso": alerta si algún precio < UMBRAL_PRECIO_BAJO.
 *  - Precios mezclados: alerta si el MISMO documento tiene líneas por debajo de
 *    UMBRAL_PRECIO_BAJO y líneas desde UMBRAL_PRECIO_ALTO (dos escalas).
 *    Esta regla se aplica sin importar la moneda, y también es la única que
 *    cubre monedas no reconocidas.
 *
 * @param {Object} opciones
 * @param {string} opciones.monedaNombre - Nombre de la moneda del encabezado
 * @param {Array<{precio: *, ubicacion?: string}>} opciones.precios - Precios del detalle
 * @param {string} [opciones.contexto] - "pedido" | "compra" (solo para el texto)
 * @returns {{alerta: boolean, tipo: string, motivo: string|null, motivos: string[], moneda: string,
 *            mensaje: string, totalSospechosos: number, totalPrecios: number,
 *            detalles: Array<{ubicacion: string, precio: number, precioTexto: string}>, truncado: boolean}}
 */
export function analizarConcordanciaMoneda({ monedaNombre, precios, contexto = "" } = {}) {
    const moneda = String(monedaNombre ?? "").trim();
    const tipo = clasificarMoneda(moneda);

    const items = (Array.isArray(precios) ? precios : [])
        .map((item) => ({
            ubicacion: String(item?.ubicacion ?? "Línea sin identificar"),
            precio: aNumero(item?.precio),
        }))
        .filter((item) => Number.isFinite(item.precio) && item.precio > 0);

    const resultadoBase = {
        alerta: false,
        tipo,
        motivo: null,
        motivos: [],
        moneda,
        mensaje: "",
        totalSospechosos: 0,
        totalPrecios: items.length,
        detalles: [],
        truncado: false,
    };

    if (items.length === 0) return resultadoBase;

    const bajos = items.filter((item) => item.precio < UMBRAL_PRECIO_BAJO);
    const altos = items.filter((item) => item.precio >= UMBRAL_PRECIO_ALTO);

    // ── Motivos (pueden acumularse) ────────────────────────────────────────────
    // 1) La moneda del encabezado no concuerda con la magnitud de los precios.
    // 2) Mezcla de escalas DENTRO del mismo documento (regla independiente de la
    //    moneda): unas líneas en centavos y otras en cientos/miles.
    const motivos = evaluarMotivos({ tipo, nBajos: bajos.length, nAltos: altos.length });

    if (motivos.length === 0) {
        return resultadoBase;
    }

    // Líneas que se listan: las que contradicen la moneda del encabezado. Si la
    // moneda no se reconoce, se listan las dos escalas.
    let sospechosos;
    if (motivos.includes(MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE)) {
        sospechosos = altos;
    } else if (motivos.includes(MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO)) {
        sospechosos = bajos;
    } else {
        sospechosos = items.filter(
            (item) => item.precio < UMBRAL_PRECIO_BAJO || item.precio >= UMBRAL_PRECIO_ALTO,
        );
    }

    const total = sospechosos.length;
    const mensaje = construirMensajeMonedaPrecios({
        motivos,
        moneda,
        contexto,
        nBajos: bajos.length,
        nAltos: altos.length,
    });

    const detalles = sospechosos.slice(0, MAX_LINEAS_MOSTRADAS).map((item) => ({
        ubicacion: item.ubicacion,
        precio: item.precio,
        precioTexto: formatearPrecio(item.precio),
    }));

    return {
        ...resultadoBase,
        alerta: true,
        motivo: motivos[0],
        motivos,
        mensaje,
        totalSospechosos: total,
        totalPrecios: items.length,
        detalles,
        truncado: total > detalles.length,
    };
}

/**
 * Construye el HTML del cuerpo de la alerta (para SweetAlert).
 * Nunca lanza: si no hay alerta devuelve cadena vacía.
 * @param {ReturnType<typeof analizarConcordanciaMoneda>} aviso
 * @returns {string}
 */
export function htmlAlertaMonedaPrecios(aviso) {
    if (!aviso || !aviso.alerta) return "";
    const lineas = (aviso.detalles || [])
        .map(
            (detalle) =>
                `<li><strong>${escaparHtml(detalle.ubicacion)}</strong>: ${escaparHtml(detalle.precioTexto)}</li>`,
        )
        .join("");
    const restantes = aviso.truncado
        ? `<p class="text-xs text-gray-600 mt-1">… y ${aviso.totalSospechosos - aviso.detalles.length} línea(s) más.</p>`
        : "";

    return `
    <div class="text-left">
      <p class="text-sm mb-2">${aviso.mensaje}</p>
      <div class="bg-yellow-50 border border-yellow-300 rounded p-2 max-h-40 overflow-y-auto">
        <ul class="list-disc pl-4 space-y-1 text-xs">${lineas}</ul>
        ${restantes}
      </div>
      <p class="text-xs text-gray-500 mt-3">
        Es solo una advertencia: si los precios son correctos puedes continuar y guardar.
      </p>
    </div>
  `;
}
