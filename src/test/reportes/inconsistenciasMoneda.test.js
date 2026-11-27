// src/test/reportes/inconsistenciasMoneda.test.js
// Pruebas del servicio del reporte de inconsistencias moneda ↔ precios.

import { describe, it, expect, vi, afterEach } from "vitest";
import { getInconsistenciasMonedaPrecios } from "../../services/reportes/reportesService";

function mockFetch(body, ok = true, status = 200) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const respuestaOK = {
  success: true,
  umbrales: { bajo: 10, alto: 50 },
  documentos: [
    {
      tipo: "Compra",
      id: 1162,
      numero: 1162,
      numeroTexto: "COMP-001162",
      fecha: "2026-10-22",
      tercero: "MYRIAN CECILIA VILLAMIL",
      idMoneda: 2,
      moneda: "Peso Colombiano (COP)",
      tipoMoneda: "PESO",
      totalLineas: 20,
      nBajos: 4,
      nAltos: 16,
      lineas: [{ descripcion: "CLAVEL WHITE FANCY", precio: 0.14 }],
    },
  ],
  totales: { documentos: 1, pedidos: 0, compras: 1, lineas: 4 },
  truncado: false,
};

describe("getInconsistenciasMonedaPrecios", () => {
  it("devuelve los documentos y totales del API", async () => {
    vi.stubGlobal("fetch", mockFetch(respuestaOK));

    const data = await getInconsistenciasMonedaPrecios({
      fechaInicio: "2026-01-01",
      fechaFin: "2026-12-31",
    });

    expect(data.success).toBe(true);
    expect(data.documentos).toHaveLength(1);
    expect(data.documentos[0].numeroTexto).toBe("COMP-001162");
    expect(data.totales.compras).toBe(1);
    expect(data.umbrales.bajo).toBe(10);
  });

  it("envía el rango de fechas y los umbrales por POST", async () => {
    const fetchMock = mockFetch(respuestaOK);
    vi.stubGlobal("fetch", fetchMock);

    await getInconsistenciasMonedaPrecios({
      fechaInicio: "2026-01-01",
      fechaFin: "2026-06-30",
      tipo: "compras",
      umbralBajo: 10,
      umbralAlto: 50,
    });

    const [url, opciones] = fetchMock.mock.calls[0];
    const cuerpo = JSON.parse(opciones.body);

    expect(String(url)).toContain("ApiInconsistenciasMonedaPrecios.php");
    expect(opciones.method).toBe("POST");
    expect(cuerpo).toMatchObject({
      fechaInicio: "2026-01-01",
      fechaFin: "2026-06-30",
      tipo: "compras",
      umbralBajo: 10,
      umbralAlto: 50,
    });
  });

  it("retorna fallback ante error HTTP", async () => {
    vi.stubGlobal("fetch", mockFetch({}, false, 500));

    const data = await getInconsistenciasMonedaPrecios({ fechaInicio: "2026-01-01", fechaFin: "2026-12-31" });

    expect(data.success).toBe(false);
    expect(data.documentos).toEqual([]);
    expect(data.totales.documentos).toBe(0);
    expect(data.umbrales).toEqual({ bajo: 10, alto: 50 });
  });

  it("retorna fallback ante error de red", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));

    const data = await getInconsistenciasMonedaPrecios({ fechaInicio: "2026-01-01", fechaFin: "2026-12-31" });

    expect(data.success).toBe(false);
    expect(data.documentos).toEqual([]);
    expect(data.message).toBe("Network error");
  });

  it("propaga el mensaje cuando success es false", async () => {
    vi.stubGlobal("fetch", mockFetch({ success: false, message: "Datos incompletos" }));

    const data = await getInconsistenciasMonedaPrecios({ fechaInicio: "", fechaFin: "" });

    expect(data.success).toBe(false);
    expect(data.message).toBe("Datos incompletos");
    expect(data.documentos).toEqual([]);
  });
});
