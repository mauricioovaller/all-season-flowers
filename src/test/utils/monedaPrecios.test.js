// src/test/utils/monedaPrecios.test.js
// Pruebas unitarias del aviso NO bloqueante de concordancia moneda ↔ precios.
// Cubre la utilidad pura (sin React, sin fetch, sin SweetAlert).

import { describe, it, expect } from "vitest";
import {
  aNumero,
  clasificarMoneda,
  formatearPrecio,
  extraerPreciosDeEmpaques,
  analizarConcordanciaMoneda,
  analizarResumenMoneda,
  evaluarMotivos,
  construirMensajeMonedaPrecios,
  htmlAlertaMonedaPrecios,
  TIPO_MONEDA,
  MOTIVO,
  ETIQUETA_MOTIVO,
  UMBRAL_PRECIO_ALTO,
  UMBRAL_PRECIO_BAJO,
  MAX_LINEAS_MOSTRADAS,
} from "../../utils/monedaPrecios.js";

const USD = "Dólar Americano (USD)";
const COP = "Peso Colombiano (COP)";
const EUR = "Euro (EUR)";

// ─── aNumero ─────────────────────────────────────────────────────────────────

describe("aNumero", () => {
  it("acepta números", () => {
    expect(aNumero(0.15)).toBe(0.15);
    expect(aNumero(3500)).toBe(3500);
  });

  it("acepta strings con punto decimal", () => {
    expect(aNumero("0.15")).toBe(0.15);
    expect(aNumero(" 5.4 ")).toBe(5.4);
  });

  it("acepta coma decimal (como los formularios)", () => {
    expect(aNumero("0,15")).toBe(0.15);
    expect(aNumero("5,4")).toBe(5.4);
  });

  it("devuelve NaN con vacío, null, undefined o texto", () => {
    expect(Number.isNaN(aNumero(""))).toBe(true);
    expect(Number.isNaN(aNumero("   "))).toBe(true);
    expect(Number.isNaN(aNumero(null))).toBe(true);
    expect(Number.isNaN(aNumero(undefined))).toBe(true);
    expect(Number.isNaN(aNumero("abc"))).toBe(true);
    expect(Number.isNaN(aNumero(NaN))).toBe(true);
  });
});

// ─── clasificarMoneda (multicliente: solo por nombre) ────────────────────────

describe("clasificarMoneda", () => {
  it("reconoce el dólar como moneda fuerte", () => {
    expect(clasificarMoneda(USD)).toBe(TIPO_MONEDA.FUERTE);
    expect(clasificarMoneda("USD")).toBe(TIPO_MONEDA.FUERTE);
    expect(clasificarMoneda("Dolar Americano")).toBe(TIPO_MONEDA.FUERTE);
  });

  it("reconoce el euro como moneda fuerte", () => {
    expect(clasificarMoneda(EUR)).toBe(TIPO_MONEDA.FUERTE);
    expect(clasificarMoneda("EURO")).toBe(TIPO_MONEDA.FUERTE);
  });

  it("reconoce el peso colombiano como moneda peso", () => {
    expect(clasificarMoneda(COP)).toBe(TIPO_MONEDA.PESO);
    expect(clasificarMoneda("Peso Colombiano")).toBe(TIPO_MONEDA.PESO);
    expect(clasificarMoneda("COP")).toBe(TIPO_MONEDA.PESO);
  });

  it("reconoce otros pesos (no depende del cliente)", () => {
    expect(clasificarMoneda("Peso Mexicano (MXN)")).toBe(TIPO_MONEDA.PESO);
    expect(clasificarMoneda("Peso Chileno (CLP)")).toBe(TIPO_MONEDA.PESO);
  });

  it("devuelve DESCONOCIDA con nombre vacío o no reconocido", () => {
    expect(clasificarMoneda("")).toBe(TIPO_MONEDA.DESCONOCIDA);
    expect(clasificarMoneda(null)).toBe(TIPO_MONEDA.DESCONOCIDA);
    expect(clasificarMoneda(undefined)).toBe(TIPO_MONEDA.DESCONOCIDA);
    expect(clasificarMoneda("Real Brasileño (BRL)")).toBe(TIPO_MONEDA.DESCONOCIDA);
  });
});

// ─── Casos normales: NO deben alertar ────────────────────────────────────────

describe("analizarConcordanciaMoneda — casos correctos", () => {
  it("USD con precios por tallo/bouquet típicos no alerta", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: 0.15 }, { precio: "0,25" }, { precio: "0,75" }, { precio: "1,5" }, { precio: 5.4 }],
    });
    expect(aviso.alerta).toBe(false);
    expect(aviso.motivo).toBeNull();
    expect(aviso.totalSospechosos).toBe(0);
  });

  it("COP con precios en cientos/miles no alerta", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: COP,
      precios: [{ precio: 100 }, { precio: 300 }, { precio: "500" }, { precio: 1500 }, { precio: 3500 }],
    });
    expect(aviso.alerta).toBe(false);
    expect(aviso.totalSospechosos).toBe(0);
  });

  it("EUR con precios con decimales no alerta", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: EUR,
      precios: [{ precio: 0.2 }, { precio: 4.5 }],
    });
    expect(aviso.alerta).toBe(false);
  });

  it("sin precios no alerta", () => {
    const aviso = analizarConcordanciaMoneda({ monedaNombre: USD, precios: [] });
    expect(aviso.alerta).toBe(false);
    expect(aviso.totalPrecios).toBe(0);
    expect(aviso.mensaje).toBe("");
  });

  it("sin argumentos no lanza", () => {
    const aviso = analizarConcordanciaMoneda();
    expect(aviso.alerta).toBe(false);
    expect(aviso.tipo).toBe(TIPO_MONEDA.DESCONOCIDA);
  });

  it("ignora precios inválidos, cero o negativos", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: 0 }, { precio: -5 }, { precio: "" }, { precio: "abc" }, { precio: 0.3 }],
    });
    expect(aviso.alerta).toBe(false);
    expect(aviso.totalPrecios).toBe(1);
  });
});

// ─── Inversión de moneda: SÍ debe alertar ────────────────────────────────────

describe("analizarConcordanciaMoneda — moneda vs precios invertidos", () => {
  it("USD con precios en pesos alerta (caso factura 2663)", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: 0.3 }, { precio: 3500 }, { precio: 142 }],
      contexto: "pedido",
    });
    expect(aviso.alerta).toBe(true);
    expect(aviso.motivo).toBe(MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE);
    expect(aviso.totalSospechosos).toBe(2);
    expect(aviso.detalles).toHaveLength(2);
    expect(aviso.detalles[0].precio).toBe(3500);
    expect(aviso.mensaje).toContain("Dólar Americano");
  });

  it("COP con precios en dólares alerta (caso compras 0,13 / 0,14)", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: COP,
      precios: [{ precio: 0.13 }, { precio: "0,14" }, { precio: 0.16 }],
      contexto: "compra",
    });
    expect(aviso.alerta).toBe(true);
    expect(aviso.motivo).toBe(MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO);
    expect(aviso.totalSospechosos).toBe(3);
    expect(aviso.mensaje).toContain("Peso Colombiano");
  });

  it("detecta solo la línea fuera de rango cuando el resto está bien", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: COP,
      precios: [{ precio: 3500 }, { precio: 2800 }, { precio: 0.13 }],
    });
    expect(aviso.alerta).toBe(true);
    expect(aviso.totalSospechosos).toBe(1);
    expect(aviso.detalles[0].precio).toBe(0.13);
    expect(aviso.totalPrecios).toBe(3);
  });

  it("respeta los umbrales exportados", () => {
    const justoAlto = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: UMBRAL_PRECIO_ALTO }],
    });
    expect(justoAlto.alerta).toBe(true);

    const apenasBajo = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: UMBRAL_PRECIO_ALTO - 0.01 }],
    });
    expect(apenasBajo.alerta).toBe(false);

    const justoBajo = analizarConcordanciaMoneda({
      monedaNombre: COP,
      precios: [{ precio: UMBRAL_PRECIO_BAJO - 0.01 }],
    });
    expect(justoBajo.alerta).toBe(true);

    const apenasEnRango = analizarConcordanciaMoneda({
      monedaNombre: COP,
      precios: [{ precio: UMBRAL_PRECIO_BAJO }],
    });
    expect(apenasEnRango.alerta).toBe(false);
  });
});

// ─── Moneda desconocida: regla genérica (sin falsos positivos) ───────────────

describe("analizarConcordanciaMoneda — moneda desconocida", () => {
  it("no alerta si todos los precios son de la misma magnitud (bajos)", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: "Real Brasileño (BRL)",
      precios: [{ precio: 0.5 }, { precio: 2.3 }, { precio: 5.4 }],
    });
    expect(aviso.alerta).toBe(false);
    expect(aviso.tipo).toBe(TIPO_MONEDA.DESCONOCIDA);
  });

  it("no alerta si todos los precios son de la misma magnitud (altos)", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: "Real Brasileño (BRL)",
      precios: [{ precio: 300 }, { precio: 1500 }],
    });
    expect(aviso.alerta).toBe(false);
  });

  it("alerta cuando mezcla magnitudes muy distintas", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: "Real Brasileño (BRL)",
      precios: [{ precio: 0.15 }, { precio: 1500 }],
    });
    expect(aviso.alerta).toBe(true);
    expect(aviso.motivo).toBe(MOTIVO.PRECIOS_MEZCLADOS);
    expect(aviso.totalSospechosos).toBe(2);
  });
});

// ─── Precios mezclados dentro del MISMO documento (todas las monedas) ───────

describe("analizarConcordanciaMoneda — precios mezclados en el mismo documento", () => {
  it("USD con una línea en centavos y otra en pesos reporta mezcla", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: 0.15 }, { precio: 3500 }],
    });
    expect(aviso.alerta).toBe(true);
    expect(aviso.motivos).toContain(MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE);
    expect(aviso.motivos).toContain(MOTIVO.PRECIOS_MEZCLADOS);
    // Solo se listan las líneas que contradicen la moneda (la de pesos)
    expect(aviso.totalSospechosos).toBe(1);
    expect(aviso.detalles[0].precio).toBe(3500);
    expect(aviso.mensaje).toContain("mezcla precios de dos escalas");
  });

  it("COP con una línea en pesos y otra en dólares reporta mezcla", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: COP,
      precios: [{ precio: 3500 }, { precio: 0.13 }],
    });
    expect(aviso.motivos).toContain(MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO);
    expect(aviso.motivos).toContain(MOTIVO.PRECIOS_MEZCLADOS);
    expect(aviso.totalSospechosos).toBe(1);
    expect(aviso.detalles[0].precio).toBe(0.13);
  });

  it("detecta la mezcla aunque haya muchas líneas correctas", () => {
    const precios = [
      ...Array.from({ length: 20 }, () => ({ precio: 3500 })),
      { precio: 0.15, ubicacion: "Empaque 4 · Producto 2" },
    ];
    const aviso = analizarConcordanciaMoneda({ monedaNombre: COP, precios });
    expect(aviso.motivos).toContain(MOTIVO.PRECIOS_MEZCLADOS);
    expect(aviso.totalSospechosos).toBe(1);
    expect(aviso.detalles[0].ubicacion).toBe("Empaque 4 · Producto 2");
  });

  it("no reporta mezcla si todas las líneas están en la misma escala", () => {
    expect(
      analizarConcordanciaMoneda({ monedaNombre: USD, precios: [{ precio: 0.15 }, { precio: 5.4 }] }).motivos,
    ).toEqual([]);
    expect(
      analizarConcordanciaMoneda({ monedaNombre: COP, precios: [{ precio: 300 }, { precio: 3500 }] }).motivos,
    ).toEqual([]);
  });

  it("motivos queda vacío cuando no hay alerta", () => {
    const aviso = analizarConcordanciaMoneda({ monedaNombre: USD, precios: [{ precio: 0.2 }] });
    expect(aviso.alerta).toBe(false);
    expect(aviso.motivos).toEqual([]);
    expect(aviso.motivo).toBeNull();
  });
});

// ─── Detalles y truncado ────────────────────────────────────────────────────

describe("analizarConcordanciaMoneda — detalles", () => {
  it("trunca la lista de líneas mostradas", () => {
    const precios = Array.from({ length: MAX_LINEAS_MOSTRADAS + 4 }, (_, i) => ({
      precio: 3500,
      ubicacion: `Empaque 1 · Producto ${i + 1}`,
    }));
    const aviso = analizarConcordanciaMoneda({ monedaNombre: USD, precios });
    expect(aviso.totalSospechosos).toBe(MAX_LINEAS_MOSTRADAS + 4);
    expect(aviso.detalles).toHaveLength(MAX_LINEAS_MOSTRADAS);
    expect(aviso.truncado).toBe(true);
  });

  it("incluye la ubicación y el precio formateado", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: 3500, ubicacion: "Empaque 2 · Producto 1 (CLAVEL BLANCO)" }],
    });
    expect(aviso.detalles[0].ubicacion).toContain("CLAVEL BLANCO");
    expect(aviso.detalles[0].precioTexto).toBe("3.500");
  });
});

// ─── extraerPreciosDeEmpaques ───────────────────────────────────────────────

describe("extraerPreciosDeEmpaques", () => {
  const empaques = [
    {
      items: [
        { descripcion: "CLAVEL WHITE", esBouquet: false, precioVenta: "0,13", precioCompra: "0,10" },
        { descripcion: "BOUQUET FREEDOM", esBouquet: true, precioVenta: "5,4", precioCompra: "4" },
      ],
    },
    { items: [{ esBouquet: false, precioVenta: "3500" }] },
  ];

  it("arma la ubicación con empaque, tipo, número y descripción", () => {
    const lista = extraerPreciosDeEmpaques(empaques, "precioVenta");
    expect(lista).toHaveLength(3);
    expect(lista[0].ubicacion).toBe("Empaque 1 · Producto 1 (CLAVEL WHITE)");
    expect(lista[1].ubicacion).toBe("Empaque 1 · Bouquet 2 (BOUQUET FREEDOM)");
    expect(lista[2].ubicacion).toBe("Empaque 2 · Producto 1");
  });

  it("toma el campo de precio indicado", () => {
    const venta = extraerPreciosDeEmpaques(empaques, "precioVenta");
    const compra = extraerPreciosDeEmpaques(empaques, "precioCompra");
    expect(venta[0].precio).toBe("0,13");
    expect(compra[0].precio).toBe("0,10");
  });

  it("no lanza con empaques vacíos o inválidos", () => {
    expect(extraerPreciosDeEmpaques([], "precioVenta")).toEqual([]);
    expect(extraerPreciosDeEmpaques(undefined, "precioVenta")).toEqual([]);
    expect(extraerPreciosDeEmpaques([{ items: null }], "precioVenta")).toEqual([]);
  });

  it("se integra con analizarConcordanciaMoneda", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: extraerPreciosDeEmpaques(empaques, "precioVenta"),
    });
    // El único precio fuera de rango es el 3500 del empaque 2
    expect(aviso.alerta).toBe(true);
    expect(aviso.totalSospechosos).toBe(1);
    expect(aviso.detalles[0].ubicacion).toBe("Empaque 2 · Producto 1");
  });
});

// ─── htmlAlertaMonedaPrecios ────────────────────────────────────────────────

describe("htmlAlertaMonedaPrecios", () => {
  it("devuelve cadena vacía si no hay alerta", () => {
    expect(htmlAlertaMonedaPrecios(null)).toBe("");
    expect(htmlAlertaMonedaPrecios({ alerta: false })).toBe("");
  });

  it("incluye mensaje, líneas y aviso de que no bloquea", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: 3500, ubicacion: "Empaque 1 · Producto 1" }],
      contexto: "pedido",
    });
    const html = htmlAlertaMonedaPrecios(aviso);
    expect(html).toContain("Empaque 1 · Producto 1");
    expect(html).toContain("3.500");
    expect(html).toContain("advertencia");
  });

  it("escapa el HTML de la descripción del producto", () => {
    const aviso = analizarConcordanciaMoneda({
      monedaNombre: USD,
      precios: [{ precio: 3500, ubicacion: 'Empaque 1 · Producto 1 (<script>alert("x")</script>)' }],
    });
    const html = htmlAlertaMonedaPrecios(aviso);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("agrega el pie de líneas restantes cuando trunca", () => {
    const precios = Array.from({ length: MAX_LINEAS_MOSTRADAS + 2 }, () => ({ precio: 3500 }));
    const aviso = analizarConcordanciaMoneda({ monedaNombre: USD, precios });
    const html = htmlAlertaMonedaPrecios(aviso);
    expect(html).toContain("2 línea(s) más");
  });
});

// ─── formatearPrecio ────────────────────────────────────────────────────────

describe("formatearPrecio", () => {
  it("formatea con convención es-CO", () => {
    expect(formatearPrecio(0.15)).toBe("0,15");
    expect(formatearPrecio(1500)).toBe("1.500");
    expect(formatearPrecio("0,001")).toBe("0,001");
  });
});

// ─── evaluarMotivos (regla única compartida con el reporte) ─────────────────

describe("evaluarMotivos", () => {
  it("moneda fuerte: solo alerta por precios altos", () => {
    expect(evaluarMotivos({ tipo: TIPO_MONEDA.FUERTE, nBajos: 5, nAltos: 0 })).toEqual([]);
    expect(evaluarMotivos({ tipo: TIPO_MONEDA.FUERTE, nBajos: 0, nAltos: 2 })).toEqual([
      MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE,
    ]);
  });

  it("moneda peso: solo alerta por precios bajos", () => {
    expect(evaluarMotivos({ tipo: TIPO_MONEDA.PESO, nBajos: 0, nAltos: 10 })).toEqual([]);
    expect(evaluarMotivos({ tipo: TIPO_MONEDA.PESO, nBajos: 3, nAltos: 0 })).toEqual([
      MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO,
    ]);
  });

  it("agrega el motivo de mezcla cuando hay las dos escalas", () => {
    const motivos = evaluarMotivos({ tipo: TIPO_MONEDA.PESO, nBajos: 4, nAltos: 16 });
    expect(motivos).toEqual([MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO, MOTIVO.PRECIOS_MEZCLADOS]);
  });

  it("moneda desconocida: solo reporta mezcla", () => {
    expect(evaluarMotivos({ tipo: TIPO_MONEDA.DESCONOCIDA, nBajos: 5, nAltos: 0 })).toEqual([]);
    const motivos = evaluarMotivos({ tipo: TIPO_MONEDA.DESCONOCIDA, nBajos: 1, nAltos: 1 });
    expect(motivos).toEqual([MOTIVO.PRECIOS_MEZCLADOS]);
  });

  it("sin argumentos devuelve lista vacía", () => {
    expect(evaluarMotivos()).toEqual([]);
  });
});

// ─── analizarResumenMoneda (lo usa el reporte de inconsistencias) ───────────

describe("analizarResumenMoneda", () => {
  it("detecta un documento COP con precios en dólares", () => {
    const resumen = analizarResumenMoneda({ monedaNombre: COP, totalLineas: 20, nBajos: 4, nAltos: 16 });
    expect(resumen.alerta).toBe(true);
    expect(resumen.motivos).toContain(MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO);
    expect(resumen.motivos).toContain(MOTIVO.PRECIOS_MEZCLADOS);
    expect(resumen.etiquetas).toHaveLength(2);
    expect(resumen.mensaje).toContain("Peso Colombiano");
  });

  it("detecta un documento USD con precios en pesos", () => {
    const resumen = analizarResumenMoneda({ monedaNombre: USD, totalLineas: 2, nBajos: 0, nAltos: 1 });
    expect(resumen.alerta).toBe(true);
    expect(resumen.motivos).toEqual([MOTIVO.PRECIOS_ALTOS_EN_MONEDA_FUERTE]);
    expect(resumen.etiquetas[0]).toContain("altos");
  });

  it("no alerta un documento correcto", () => {
    const resumen = analizarResumenMoneda({ monedaNombre: USD, totalLineas: 5, nBajos: 5, nAltos: 0 });
    expect(resumen.alerta).toBe(false);
    expect(resumen.motivos).toEqual([]);
    expect(resumen.mensaje).toBe("");
  });

  it("devuelve los conteos recibidos", () => {
    const resumen = analizarResumenMoneda({ monedaNombre: COP, totalLineas: 10, nBajos: 2, nAltos: 8 });
    expect(resumen.nBajos).toBe(2);
    expect(resumen.nAltos).toBe(8);
    expect(resumen.totalLineas).toBe(10);
  });
});

// ─── extraerPreciosDeEmpaques con arreglo "productos" (ventas comisión) ─────

describe("extraerPreciosDeEmpaques — campoItems", () => {
  it("lee las líneas de empaques.productos", () => {
    const empaques = [
      { productos: [{ descripcion: "CLAVEL", precioVenta: "0,25" }, { descripcion: "BOUQUET", precioVenta: "4,5" }] },
    ];
    const lista = extraerPreciosDeEmpaques(empaques, "precioVenta", "productos");
    expect(lista).toHaveLength(2);
    expect(lista[0].ubicacion).toBe("Empaque 1 · Producto 1 (CLAVEL)");
    expect(lista[1].precio).toBe("4,5");
  });

  it("con el campo por defecto no encuentra las líneas de productos", () => {
    const empaques = [{ productos: [{ precioVenta: "0,25" }] }];
    expect(extraerPreciosDeEmpaques(empaques, "precioVenta")).toEqual([]);
  });
});

// ─── construirMensajeMonedaPrecios / ETIQUETA_MOTIVO ────────────────────────

describe("construirMensajeMonedaPrecios", () => {
  it("arma un párrafo por cada motivo", () => {
    const mensaje = construirMensajeMonedaPrecios({
      motivos: [MOTIVO.PRECIOS_BAJOS_EN_MONEDA_PESO, MOTIVO.PRECIOS_MEZCLADOS],
      moneda: COP,
      contexto: "compra",
      nBajos: 4,
      nAltos: 16,
    });
    expect(mensaje).toContain("esta compra");
    expect(mensaje).toContain("mezcla precios de dos escalas");
    expect(mensaje).toContain("4 línea");
    expect(mensaje).toContain("16 línea");
  });

  it("devuelve cadena vacía si no hay motivos", () => {
    expect(construirMensajeMonedaPrecios({ motivos: [] })).toBe("");
    expect(construirMensajeMonedaPrecios()).toBe("");
  });

  it("cada motivo tiene su etiqueta corta", () => {
    Object.values(MOTIVO).forEach((motivo) => {
      expect(ETIQUETA_MOTIVO[motivo]).toBeTruthy();
    });
  });
});
