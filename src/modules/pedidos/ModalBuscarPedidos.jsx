// src/modules/pedidos/ModalBuscarPedidos.jsx
import React, { useState, useEffect } from "react";
import { buscarPedidos } from "../../services/pedidos/pedidosService";

export default function ModalBuscarPedidos({ isOpen, onClose, onSeleccionarPedido }) {
  const [filtros, setFiltros] = useState({
    filtroNumero: "",
    filtroCliente: "",
    filtroFecha: "",
    filtroEstado: "todos",
    filtroAgencia: "",
    filtroFactura: ""
  });

  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  // Estados para la paginación
  const [paginaActual, setPaginaActual] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const pedidosPorPagina = 10;

  // Cargar pedidos cuando se abre el modal o cambian los filtros
  useEffect(() => {
    if (isOpen) {
      buscarPedidosConFiltros();
    }
  }, [isOpen, paginaActual]);

  const buscarPedidosConFiltros = async () => {
    try {
      setCargando(true);
      setError(null);

      const res = await buscarPedidos({
        ...filtros,
        pagina: paginaActual,
        porPagina: pedidosPorPagina
      });

      if (res.success) {
        setPedidos(res.pedidos || []);
        // Calcular total de páginas
        const total = Math.ceil((res.total || 0) / pedidosPorPagina);
        setTotalPaginas(total || 1);
      } else {
        setError(res.message || "Error al buscar pedidos");
      }
    } catch (err) {
      console.error("Error buscando pedidos:", err);
      setError("No se pudo conectar con el servidor");
    } finally {
      setCargando(false);
    }
  };

  const handleFiltroChange = (campo, valor) => {
    setFiltros(prev => ({
      ...prev,
      [campo]: valor
    }));
  };

  const handleBuscar = () => {
    setPaginaActual(1); // Reiniciar a primera página
    buscarPedidosConFiltros();
  };

  const handleLimpiarFiltros = () => {
    setFiltros({
      filtroNumero: "",
      filtroCliente: "",
      filtroFecha: "",
      filtroEstado: "todos",
      filtroAgencia: "",
      filtroFactura: ""
    });
    setPaginaActual(1);
  };

  const handleSeleccionar = (pedido) => {
    onSeleccionarPedido({ ...pedido, duplicar: false });
    onClose();
  };

  const handleDuplicar = (pedido, e) => {
    e.stopPropagation();
    onSeleccionarPedido({ ...pedido, duplicar: true });
    onClose();
  };

  // Formatear fecha para mostrar - corrigiendo desfase de zona horaria
  const formatFecha = (fechaStr) => {
    if (!fechaStr) return "";
    // Agregar hora explícita para evitar desfase de zona horaria
    const fecha = new Date(fechaStr + 'T00:00:00');
    return fecha.toLocaleDateString('es-CO');
  };

  // Línea secundaria compacta: datos separados por "·" sin etiquetas
  const lineaSecundaria = (pedido) => {
    const partes = [
      pedido.cliente,
      formatFecha(pedido.fechaEntrega),
      pedido.agencia || "Sin agencia",
      formatFactura(pedido.factura),
      pedido.purchaseOrder,
    ].filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
    return partes.join(" · ");
  };

  // Formatear número de factura (FACT-000123) o "Sin factura" si no tiene
  const formatFactura = (factura) => {
    if (!factura && factura !== 0) return "Sin factura";
    const numero = parseInt(factura, 10);
    if (!numero || numero <= 0) return "Sin factura";
    return `FACT-${String(numero).padStart(6, "0")}`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-6 border-b">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-gray-800">Buscar Pedidos</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 text-2xl"
            >
              ×
            </button>
          </div>

          {/* Filtros */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Número Pedido
              </label>
              <input
                type="text"
                value={filtros.filtroNumero}
                onChange={(e) => handleFiltroChange("filtroNumero", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="PED-000123 o 123"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Cliente
              </label>
              <input
                type="text"
                value={filtros.filtroCliente}
                onChange={(e) => handleFiltroChange("filtroCliente", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="Nombre del cliente"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Fecha
              </label>
              <input
                type="date"
                value={filtros.filtroFecha}
                onChange={(e) => handleFiltroChange("filtroFecha", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Estado
              </label>
              <select
                value={filtros.filtroEstado}
                onChange={(e) => handleFiltroChange("filtroEstado", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="todos">Todos los estados</option>
                <option value="Pendiente">Pendiente</option>
                <option value="En Proceso">En Proceso</option>
                <option value="Completado">Completado</option>
                <option value="Cancelado">Cancelado</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Agencia
              </label>
              <input
                type="text"
                value={filtros.filtroAgencia}
                onChange={(e) => handleFiltroChange("filtroAgencia", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="Nombre de la agencia"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Número Factura
              </label>
              <input
                type="text"
                value={filtros.filtroFactura}
                onChange={(e) => handleFiltroChange("filtroFactura", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="FACT-000123 o 123"
              />
            </div>
          </div>

          {/* Botones de acción filtros */}
          <div className="flex justify-between">
            <div className="flex gap-2">
              <button
                onClick={handleBuscar}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Buscar
              </button>
              <button
                onClick={handleLimpiarFiltros}
                className="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 transition"
              >
                Limpiar
              </button>
            </div>
            <div className="text-sm text-gray-500">
              {pedidos.length} {pedidos.length === 1 ? 'pedido encontrado' : 'pedidos encontrados'}
            </div>
          </div>
        </div>

        {/* Body - Lista de pedidos */}
        <div className="flex-1 overflow-auto p-6">
          {cargando ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="mt-2 text-gray-600">Buscando pedidos...</p>
            </div>
          ) : error ? (
            <div className="text-center py-12">
              <div className="text-red-500 mb-2">⚠️</div>
              <p className="text-red-600">{error}</p>
              <button
                onClick={buscarPedidosConFiltros}
                className="mt-4 text-blue-600 hover:text-blue-800"
              >
                Reintentar
              </button>
            </div>
          ) : pedidos.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed rounded-lg">
              <div className="text-gray-400 mb-2">📦</div>
              <p className="text-gray-600">No se encontraron pedidos</p>
              <p className="text-sm text-gray-500 mt-1">Intenta con otros filtros de búsqueda</p>
            </div>
          ) : (
            <div className="space-y-2">
              {pedidos.map((pedido) => (
                <div
                  key={pedido.idPedido}
                  className={`border rounded-lg px-3 py-2 hover:bg-gray-50 transition cursor-pointer ${pedido.anulado ? 'opacity-60' : ''}`}
                  onClick={() => handleSeleccionar(pedido)}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-gray-800 whitespace-nowrap">
                      {pedido.numeroPedido || `PED-${String(pedido.idPedido).padStart(6, '0')}`}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${pedido.estado === 'Completado' ? 'bg-green-100 text-green-800' :
                        pedido.estado === 'En Proceso' ? 'bg-yellow-100 text-yellow-800' :
                          pedido.estado === 'Cancelado' ? 'bg-red-100 text-red-800' :
                            'bg-blue-100 text-blue-800'
                      }`}>
                      {pedido.estado || 'Pendiente'}
                    </span>
                    {pedido.anulado && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-600 text-white font-semibold whitespace-nowrap">
                        ANULADO
                      </span>
                    )}
                    <div className="flex-1" />
                    <button
                      className="bg-blue-600 text-white px-2.5 py-1 rounded text-xs hover:bg-blue-700 transition whitespace-nowrap"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSeleccionar(pedido);
                      }}
                    >
                      Seleccionar
                    </button>
                    <button
                      className="bg-amber-600 text-white px-2.5 py-1 rounded text-xs hover:bg-amber-700 transition whitespace-nowrap"
                      onClick={(e) => handleDuplicar(pedido, e)}
                      title="Duplicar pedido como nuevo"
                    >
                      Duplicar
                    </button>
                  </div>
                  <div className="mt-1 text-xs text-gray-600 truncate" title={lineaSecundaria(pedido)}>
                    {lineaSecundaria(pedido)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Paginación */}
          {pedidos.length > 0 && totalPaginas > 1 && (
            <div className="mt-6 flex justify-center items-center gap-4">
              <button
                onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
                disabled={paginaActual === 1}
                className={`px-3 py-1 rounded ${paginaActual === 1 ? 'text-gray-400 cursor-not-allowed' : 'text-blue-600 hover:bg-blue-50'}`}
              >
                ← Anterior
              </button>

              <span className="text-sm text-gray-600">
                Página {paginaActual} de {totalPaginas}
              </span>

              <button
                onClick={() => setPaginaActual(p => Math.min(totalPaginas, p + 1))}
                disabled={paginaActual === totalPaginas}
                className={`px-3 py-1 rounded ${paginaActual === totalPaginas ? 'text-gray-400 cursor-not-allowed' : 'text-blue-600 hover:bg-blue-50'}`}
              >
                Siguiente →
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t">
          <div className="flex justify-between">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
            >
              Cancelar
            </button>
            <div className="text-sm text-gray-500">
              Selecciona un pedido para cargarlo en el formulario
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}