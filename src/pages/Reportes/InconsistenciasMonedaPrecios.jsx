// src/pages/Reportes/InconsistenciasMonedaPrecios.jsx
// Reporte de PEDIDOS y COMPRAS cuyos precios del detalle no concuerdan con la
// moneda del encabezado, o que mezclan dos escalas de precio.
// La regla es la MISMA del aviso de los formularios (utils/monedaPrecios.js).
import React, { useState, useMemo, useCallback } from "react";
import {
    AlertTriangle,
    Search,
    Download,
    RefreshCw,
    FileText,
    ShoppingCart,
    CreditCard,
    Calendar,
} from "lucide-react";
import { getInconsistenciasMonedaPrecios } from "../../services/reportes/reportesService";
import { CLIENTE } from "../../config/cliente";
import {
    analizarResumenMoneda,
    formatearPrecio,
    UMBRAL_PRECIO_ALTO,
    UMBRAL_PRECIO_BAJO,
} from "../../utils/monedaPrecios.js";

const hoyISO = () => new Date().toISOString().split("T")[0];
const inicioAnioISO = () => `${new Date().getFullYear()}-01-01`;

const InconsistenciasMonedaPrecios = () => {
    const [fechaInicio, setFechaInicio] = useState(inicioAnioISO);
    const [fechaFin, setFechaFin] = useState(hoyISO);
    const [tipo, setTipo] = useState("ambos");
    const [resultado, setResultado] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [busqueda, setBusqueda] = useState("");

    const consultar = useCallback(async () => {
        if (!fechaInicio || !fechaFin) {
            setError("Ingrese el rango de fechas");
            return;
        }
        if (fechaInicio > fechaFin) {
            setError("La fecha inicial no puede ser mayor a la fecha final");
            return;
        }

        setError("");
        setLoading(true);

        const data = await getInconsistenciasMonedaPrecios({
            fechaInicio,
            fechaFin,
            tipo,
            umbralBajo: UMBRAL_PRECIO_BAJO,
            umbralAlto: UMBRAL_PRECIO_ALTO,
        });

        if (!data.success) {
            setError(data.message || "Error al consultar el reporte");
            setResultado(null);
        } else {
            setResultado(data);
        }
        setLoading(false);
    }, [fechaInicio, fechaFin, tipo]);

    // NOTA: la consulta se dispara con el botón "Consultar" (no en un useEffect)
    // para no encadenar renders y para que el usuario controle el periodo.

    // Aplica la regla compartida a los conteos que devuelve el backend.
    const documentos = useMemo(() => {
        if (!resultado?.documentos) return [];
        return resultado.documentos
            .map((doc) => ({
                ...doc,
                analisis: analizarResumenMoneda({
                    monedaNombre: doc.moneda,
                    totalLineas: doc.totalLineas,
                    nBajos: doc.nBajos,
                    nAltos: doc.nAltos,
                    contexto: doc.tipo === "Compra" ? "compra" : "pedido",
                }),
            }))
            .filter((doc) => doc.analisis.alerta);
    }, [resultado]);

    const documentosFiltrados = useMemo(() => {
        const texto = busqueda.trim().toLowerCase();
        if (!texto) return documentos;
        return documentos.filter(
            (doc) =>
                doc.numeroTexto.toLowerCase().includes(texto) ||
                String(doc.numero).includes(texto) ||
                String(doc.tercero || "").toLowerCase().includes(texto) ||
                String(doc.moneda || "").toLowerCase().includes(texto),
        );
    }, [documentos, busqueda]);

    const totales = useMemo(() => {
        const pedidos = documentos.filter((d) => d.tipo === "Pedido").length;
        const compras = documentos.filter((d) => d.tipo === "Compra").length;
        const lineas = documentos.reduce((suma, d) => suma + d.lineas.length, 0);
        return { documentos: documentos.length, pedidos, compras, lineas };
    }, [documentos]);

    // ── Exportar CSV (una fila por línea con precio inconsistente) ─────────────
    const exportarCSV = () => {
        if (documentosFiltrados.length === 0) return;

        const filas = [
            [
                "Tipo",
                "Numero",
                "Fecha",
                "Cliente/Proveedor",
                "Moneda",
                "Motivo",
                "Descripcion",
                "Precio",
            ],
        ];

        documentosFiltrados.forEach((doc) => {
            const motivo = doc.analisis.etiquetas.join(" / ");
            const lineas = doc.lineas.length > 0 ? doc.lineas : [{ descripcion: "(ver detalle)", precio: "" }];
            lineas.forEach((linea) => {
                filas.push([
                    doc.tipo,
                    doc.numeroTexto,
                    doc.fecha,
                    doc.tercero,
                    doc.moneda,
                    motivo,
                    linea.descripcion,
                    linea.precio,
                ]);
            });
        });

        const csv = filas
            .map((fila) => fila.map((valor) => `"${String(valor ?? "").replace(/"/g, '""')}"`).join(";"))
            .join("\r\n");

        const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = `Inconsistencias_Moneda_${fechaInicio}_${fechaFin}.csv`;
        enlace.click();
        URL.revokeObjectURL(url);
    };

    // ── Exportar PDF ──────────────────────────────────────────────────────────
    const exportarPDF = () => {
        if (documentosFiltrados.length === 0) return;
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "letter" });

        const margen = 8;
        const anchoPagina = doc.internal.pageSize.getWidth();
        const altoPagina = doc.internal.pageSize.getHeight();
        const anchoUtil = anchoPagina - margen * 2;
        let y = margen;

        const truncar = (texto, maximo) => {
            const limpio = String(texto ?? "");
            return limpio.length > maximo ? `${limpio.substring(0, maximo - 1)}…` : limpio;
        };

        const cabecera = () => {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(13);
            doc.text(`${CLIENTE.nombreLargo || CLIENTE.nombre}`, margen, y);
            doc.setFontSize(10);
            doc.text("Reporte de inconsistencias: moneda vs. precios del detalle", margen, y + 5);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.text(`Periodo: ${fechaInicio} a ${fechaFin}`, margen, y + 10);
            doc.text(`Documentos con inconsistencia: ${documentosFiltrados.length}`, margen, y + 14);
            doc.text(`Criterio: precios por debajo de ${UMBRAL_PRECIO_BAJO} o desde ${UMBRAL_PRECIO_ALTO}`, margen, y + 18);
            y += 24;
        };

        const dibujarCabeceraTabla = () => {
            const columnas = [
                { titulo: "Tipo", ancho: 16 },
                { titulo: "Numero", ancho: 26 },
                { titulo: "Fecha", ancho: 20 },
                { titulo: "Cliente / Proveedor", ancho: 58 },
                { titulo: "Moneda", ancho: 36 },
                { titulo: "Motivo", ancho: 52 },
                { titulo: "Lineas con precio inconsistente", ancho: anchoUtil - 208 },
            ];
            doc.setFillColor(22, 101, 52);
            doc.setTextColor(255, 255, 255);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(7.5);
            let x = margen;
            columnas.forEach((col) => {
                doc.rect(x, y, col.ancho, 6, "F");
                doc.text(col.titulo, x + 1, y + 4);
                x += col.ancho;
            });
            doc.setTextColor(0, 0, 0);
            y += 6;
            return columnas;
        };

        cabecera();
        let columnas = dibujarCabeceraTabla();

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);

        documentosFiltrados.forEach((documento, indice) => {
            const altoFila = Math.max(
                7,
                4 + Math.min(4, Math.max(1, documento.lineas.length)) * 3.4,
            );

            if (y + altoFila > altoPagina - 12) {
                doc.addPage();
                y = margen;
                columnas = dibujarCabeceraTabla();
                doc.setFont("helvetica", "normal");
                doc.setFontSize(7);
            }

            if (indice % 2 === 0) {
                doc.setFillColor(240, 253, 244);
                doc.rect(margen, y, anchoUtil, altoFila, "F");
            }

            const valores = [
                documento.tipo,
                documento.numeroTexto,
                documento.fecha,
                truncar(documento.tercero, 38),
                truncar(documento.moneda, 24),
                truncar(documento.analisis.etiquetas.join(" / "), 34),
            ];

            let x = margen;
            valores.forEach((valor, i) => {
                doc.text(String(valor), x + 1, y + 4);
                x += columnas[i].ancho;
            });

            const lineas = documento.lineas.slice(0, 4);
            lineas.forEach((linea, i) => {
                doc.text(
                    truncar(`${linea.descripcion}: ${formatearPrecio(linea.precio)}`, 60),
                    x + 1,
                    y + 4 + i * 3.4,
                );
            });
            if (documento.lineas.length > lineas.length) {
                doc.text(`+${documento.lineas.length - lineas.length} mas`, x + 1, y + 4 + lineas.length * 3.4);
            }
            if (documento.lineas.length === 0) {
                doc.text("(mezcla de escalas: ver detalle del documento)", x + 1, y + 4);
            }

            y += altoFila;
        });

        y += 4;
        if (y > altoPagina - 20) {
            doc.addPage();
            y = margen;
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.text(`Total documentos: ${documentosFiltrados.length}`, margen, y);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.text(
            "Corrija el precio o la moneda del documento y vuelva a generar este reporte.",
            margen,
            y + 4,
        );

        doc.save(`Inconsistencias_Moneda_${fechaInicio}_${fechaFin}.pdf`);
    };

    return (
        <div className="p-4 space-y-4">
            {/* Encabezado */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                    <AlertTriangle className="w-6 h-6 text-amber-500 mt-0.5" />
                    <div>
                        <h1 className="text-lg font-bold text-gray-800">Inconsistencias moneda / precios</h1>
                        <p className="text-xs text-gray-600">
                            Pedidos y compras cuyos precios del detalle no concuerdan con la moneda del
                            encabezado, o que mezclan dos escalas de precio.
                        </p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={exportarCSV}
                        disabled={documentosFiltrados.length === 0}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border rounded hover:bg-gray-50 disabled:opacity-50"
                    >
                        <Download className="w-4 h-4" /> CSV
                    </button>
                    <button
                        onClick={exportarPDF}
                        disabled={documentosFiltrados.length === 0}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-green-700 rounded hover:bg-green-800 disabled:opacity-50"
                    >
                        <FileText className="w-4 h-4" /> PDF
                    </button>
                </div>
            </div>

            {/* Filtros */}
            <div className="bg-white border rounded-lg p-3 shadow-sm">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            <Calendar className="inline w-3 h-3 mr-1" /> Desde
                        </label>
                        <input
                            type="date"
                            value={fechaInicio}
                            onChange={(e) => setFechaInicio(e.target.value)}
                            className="w-full px-2 py-1.5 text-xs border rounded focus:ring-1 focus:ring-green-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            <Calendar className="inline w-3 h-3 mr-1" /> Hasta
                        </label>
                        <input
                            type="date"
                            value={fechaFin}
                            onChange={(e) => setFechaFin(e.target.value)}
                            className="w-full px-2 py-1.5 text-xs border rounded focus:ring-1 focus:ring-green-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Tipo</label>
                        <select
                            value={tipo}
                            onChange={(e) => setTipo(e.target.value)}
                            className="w-full px-2 py-1.5 text-xs border rounded focus:ring-1 focus:ring-green-500"
                        >
                            <option value="ambos">Pedidos y compras</option>
                            <option value="pedidos">Solo pedidos</option>
                            <option value="compras">Solo compras</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Buscar</label>
                        <input
                            type="text"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            placeholder="Número, cliente o moneda"
                            className="w-full px-2 py-1.5 text-xs border rounded focus:ring-1 focus:ring-green-500"
                        />
                    </div>
                    <div className="flex items-end gap-2">
                        <button
                            onClick={consultar}
                            disabled={loading}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-green-700 rounded hover:bg-green-800 disabled:opacity-50"
                        >
                            <Search className="w-4 h-4" /> {loading ? "Consultando…" : "Consultar"}
                        </button>
                        <button
                            onClick={() => {
                                setFechaInicio(inicioAnioISO());
                                setFechaFin(hoyISO());
                                setTipo("ambos");
                                setBusqueda("");
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border rounded hover:bg-gray-50"
                        >
                            <RefreshCw className="w-4 h-4" /> Limpiar
                        </button>
                    </div>
                </div>

                <p className="mt-2 text-[11px] text-gray-500">
                    Criterio del reporte: en dólares/euros un precio unitario desde {UMBRAL_PRECIO_ALTO} se
                    considera sospechoso; en pesos, un precio por debajo de {UMBRAL_PRECIO_BAJO}. También se
                    reporta el documento que mezcla ambas escalas. Es un aviso, no bloquea nada.
                </p>
            </div>

            {error && (
                <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                </div>
            )}

            {/* Resumen */}
            {resultado?.success && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="bg-white border rounded-lg p-3">
                        <p className="text-[11px] text-gray-500">Documentos con inconsistencia</p>
                        <p className="text-xl font-bold text-amber-600">{totales.documentos}</p>
                    </div>
                    <div className="bg-white border rounded-lg p-3">
                        <p className="text-[11px] text-gray-500">
                            <CreditCard className="inline w-3 h-3 mr-1" />Pedidos
                        </p>
                        <p className="text-xl font-bold text-gray-800">{totales.pedidos}</p>
                    </div>
                    <div className="bg-white border rounded-lg p-3">
                        <p className="text-[11px] text-gray-500">
                            <ShoppingCart className="inline w-3 h-3 mr-1" />Compras
                        </p>
                        <p className="text-xl font-bold text-gray-800">{totales.compras}</p>
                    </div>
                    <div className="bg-white border rounded-lg p-3">
                        <p className="text-[11px] text-gray-500">Líneas a revisar</p>
                        <p className="text-xl font-bold text-gray-800">{totales.lineas}</p>
                    </div>
                </div>
            )}

            {resultado?.truncado && (
                <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Se muestran los primeros 300 documentos del rango. Reduzca el periodo para ver el resto.
                </div>
            )}

            {/* Tabla */}
            <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
                {loading ? (
                    <div className="p-8 text-center text-xs text-gray-500">Consultando…</div>
                ) : documentosFiltrados.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-500">
                        {resultado
                            ? "No se encontraron inconsistencias entre moneda y precios en el periodo consultado."
                            : "Seleccione un periodo y presione Consultar."}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-xs">
                            <thead className="bg-gray-50 text-gray-600">
                                <tr>
                                    <th className="px-2 py-2 text-left font-semibold">Tipo</th>
                                    <th className="px-2 py-2 text-left font-semibold">Documento</th>
                                    <th className="px-2 py-2 text-left font-semibold">Fecha</th>
                                    <th className="px-2 py-2 text-left font-semibold">Cliente / Proveedor</th>
                                    <th className="px-2 py-2 text-left font-semibold">Moneda</th>
                                    <th className="px-2 py-2 text-left font-semibold">Motivo</th>
                                    <th className="px-2 py-2 text-left font-semibold">Precios a revisar</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {documentosFiltrados.map((documento) => (
                                    <tr key={`${documento.tipo}-${documento.id}`} className="hover:bg-amber-50/40">
                                        <td className="px-2 py-2 whitespace-nowrap">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                    documento.tipo === "Pedido"
                                                        ? "bg-blue-100 text-blue-700"
                                                        : "bg-purple-100 text-purple-700"
                                                }`}
                                            >
                                                {documento.tipo === "Pedido" ? (
                                                    <CreditCard className="w-3 h-3" />
                                                ) : (
                                                    <ShoppingCart className="w-3 h-3" />
                                                )}
                                                {documento.tipo}
                                            </span>
                                        </td>
                                        <td className="px-2 py-2 whitespace-nowrap font-mono text-[11px] font-semibold text-gray-800">
                                            {documento.numeroTexto}
                                        </td>
                                        <td className="px-2 py-2 whitespace-nowrap text-gray-700">{documento.fecha}</td>
                                        <td className="px-2 py-2 text-gray-800">{documento.tercero}</td>
                                        <td className="px-2 py-2 whitespace-nowrap text-gray-700">{documento.moneda}</td>
                                        <td className="px-2 py-2">
                                            <div className="flex flex-wrap gap-1">
                                                {documento.analisis.etiquetas.map((etiqueta) => (
                                                    <span
                                                        key={etiqueta}
                                                        className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                                                    >
                                                        {etiqueta}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="px-2 py-2">
                                            {documento.lineas.length === 0 ? (
                                                <span className="text-[10px] text-gray-500">
                                                    Mezcla de escalas en el detalle
                                                </span>
                                            ) : (
                                                <div className="space-y-0.5">
                                                    {documento.lineas.slice(0, 3).map((linea, i) => (
                                                        <p key={`${linea.descripcion}-${i}`} className="text-[11px] text-gray-700">
                                                            <span className="font-semibold">
                                                                {formatearPrecio(linea.precio)}
                                                            </span>{" "}
                                                            · {linea.descripcion}
                                                        </p>
                                                    ))}
                                                    {documento.lineas.length > 3 && (
                                                        <p className="text-[10px] text-gray-500">
                                                            +{documento.lineas.length - 3} línea(s) más
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {documentosFiltrados.length > 0 && (
                <p className="text-[11px] text-gray-500">
                    Para corregir cada caso: abra el pedido o la compra, revise el precio de las líneas
                    señaladas y/o la moneda del encabezado, y vuelva a guardar.
                </p>
            )}
        </div>
    );
};

export default InconsistenciasMonedaPrecios;
