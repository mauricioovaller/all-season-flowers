// src/modules/pedidos/Pedidos.jsx
import React, { useRef, useState, useEffect } from "react";
import { CLIENTE } from "../../config/cliente.js";
import Swal from "sweetalert2";
import { Search, Save, Plus, Download, CreditCard, XCircle } from 'lucide-react';
import PedidoHeader from "./PedidoHeader";
import PedidoEmpaque from "./PedidoEmpaque";
import ModalBuscarPedidos from "./ModalBuscarPedidos";
import ModalFactura from "./ModalFactura";
import ModalPlanilla from "./ModalPlanilla";
import ModalEtiqueta from "./ModalEtiqueta";
import ModalFitosanitario from "./ModalFitosanitario";
import { getDatosSelect, guardarPedidoCompleto, getPedidoEspecifico, razonSocialPorDefecto, anularPedido } from "../../services/pedidos/pedidosService";
import { analizarConcordanciaMoneda, extraerPreciosDeEmpaques, htmlAlertaMonedaPrecios } from "../../utils/monedaPrecios.js";

// Datos mock temporales - para fallback
const datosMock = {
  clientes: [
    { id: "1", nombre: "Cliente A - Estados Unidos" },
    { id: "2", nombre: "Cliente B - Canadá" },
    { id: "3", nombre: "Cliente C - Europa" },
  ],
  ejecutivos: [
    { id: "1", nombre: "Juan Pérez" },
    { id: "2", nombre: "María García" },
    { id: "3", nombre: "Carlos Rodríguez" },
  ],
  monedas: [
    { id: "USD", nombre: "USD" },
    { id: "EUR", nombre: "EUR" },
    { id: "COP", nombre: "COP" },
  ],
  aerolineas: [
    { id: "1", nombre: "Avianca" },
    { id: "2", nombre: "LATAM" },
    { id: "3", nombre: "American Airlines" },
  ],
  agencias: [
    { id: "1", nombre: "Agencia A" },
    { id: "2", nombre: "Agencia B" },
    { id: "3", nombre: "Agencia C" },
  ],
  productos: [
    { id: "1", descripcion: "Rosas Premium", codigo: "ROS-PREM" },
    { id: "2", descripcion: "Girasoles", codigo: "GIR-STD" },
    { id: "3", descripcion: "Lirios", codigo: "LIR-PREM" },
    { id: "4", descripcion: "Bouquet Mixto", codigo: "BOUQ-MIX" },
  ],
  variedades: [
    { id: "1", nombre: "Red Naomi", productoId: "1" },
    { id: "2", nombre: "Avalanche", productoId: "1" },
    { id: "3", nombre: "Sunflower", productoId: "2" },
  ],
  grados: [
    { id: "1", nombre: "Grado A" },
    { id: "2", nombre: "Grado B" },
    { id: "3", nombre: "Grado C" },
  ],
  tiposEmpaque: [
    { id: "1", descripcion: "Caja 100cm", equivFull: 1 },
    { id: "2", descripcion: "Caja 120cm", equivFull: 1 },
    { id: "3", descripcion: "Bolsa Plástica", equivFull: 0.5 },
    { id: "4", descripcion: "Half Box", equivFull: 0.5 },
    { id: "5", descripcion: "Quarter Box", equivFull: 0.25 },
    { id: "6", descripcion: "Eighth Box", equivFull: 0.125 },
  ],
  unidadesFacturacion: [
    { id: "1", nombre: "Tallos" },
    { id: "2", nombre: "Ramos" },
    { id: "3", nombre: "Cajas" },
    { id: "4", nombre: "Stem/Tallo" },
    { id: "5", nombre: "Bunch/Ramo" },
    { id: "6", nombre: "Bouquet" },
    { id: "7", nombre: "Consumer/Bunch" },
  ],
  predios: [
    { id: "1", nombre: "La Floresta" },
    { id: "2", nombre: "El Jardín" },
    { id: "3", nombre: "Santa Helena" },
  ]
};

// --------------------------------------------------------------
// Función para fecha actual en formato ISO (YYYY-MM-DD)
// --------------------------------------------------------------
function todayISODate() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export default function Pedidos() {
  // --------------------------------------------------------------
  // Estado del encabezado
  // --------------------------------------------------------------
  const [header, setHeader] = useState({
    noPedido: `PED-000000`,
    idRazonSocial: "",
    cliente: "",
    ejecutivo: "",
    fechaSolicitud: todayISODate(),
    fechaEntrega: "",
    moneda: "USD",
    monedaNombre: "",
    trm: "",
    poCodeEncab: "",
    observaciones: "",
    guiaMaster: "",
    guiaHija: "",
    guiaNieta: "",
    aerolinea: "",
    agencia: "",
    puertoSalida: "",
    estadoPedido: "Pendiente",
    anulado: false,
    noInvoice: "0",
    noEtiqueta: "0",
    noPlanilla: "0",
    noFito: "0",
    totalPiezas: "0",
    equivalenciaFulles: "0",
    totalTallos: "0",
    valorVenta: "0",
    tieneIVA: false,
    iva: "0",
    totalVenta: "0",
  });

  // --------------------------------------------------------------
  // NUEVO: Estado de empaques (reemplaza items)
  // --------------------------------------------------------------
  const [empaques, setEmpaques] = useState([]);

  // --------------------------------------------------------------
  // Datos de selects globales
  // --------------------------------------------------------------
  const [datosSelect, setDatosSelect] = useState({
    clientes: [],
    ejecutivos: [],
    monedas: [],
    aerolineas: [],
    agencias: [],
    productos: [],
    variedades: [],
    grados: [],
    tiposEmpaque: [],
    unidadesFacturacion: [],
    predios: [],
    conductores: [],
    ayudantes: [],
    razonesSociales: [],
  });

  // Estados de carga inicial
  const [loadingDatos, setLoadingDatos] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [anulando, setAnulando] = useState(false);
  const [menuCompacto, setMenuCompacto] = useState(false);

  // --------------------------------------------------------------
  // Refs para validaciones
  // --------------------------------------------------------------
  const headerRefs = {
    cliente: useRef(null),
    ejecutivo: useRef(null),
    fechaSolicitud: useRef(null),
    fechaEntrega: useRef(null),
    poCodeEncab: useRef(null),
    guiaMaster: useRef(null),
  };

  const [mostrarModalBuscar, setMostrarModalBuscar] = useState(false);
  const [cargandoPedido, setCargandoPedido] = useState(false);

  // --------------------------------------------------------------
  // NUEVO: Estados para documentos
  // --------------------------------------------------------------
  const [documentos, setDocumentos] = useState({
    factura: { numero: "", fecha: "", generado: false },
    planilla: { numero: "", fecha: "", generado: false },
    etiqueta: { numero: "", fecha: "", generado: false },
    fitosanitario: { numero: "", fecha: "", generado: false }
  });

  // Estados para modales
  const [mostrarModalFactura, setMostrarModalFactura] = useState(false);
  const [mostrarModalPlanilla, setMostrarModalPlanilla] = useState(false);
  const [mostrarModalEtiqueta, setMostrarModalEtiqueta] = useState(false);
  const [mostrarModalFitosanitario, setMostrarModalFitosanitario] = useState(false);

  // --------------------------------------------------------------
  // Cargar datos REALES desde la API
  // --------------------------------------------------------------
  useEffect(() => {
    async function cargarDatos() {
      try {
        setLoadingDatos(true);

        // Llamar a la API
        const datosAPI = await getDatosSelect();

        // Mapear los datos de la API al formato que necesitan los componentes
        const datosMapeados = {
          // Clientes: IdCliente, NOMBRE, IVA
          clientes: datosAPI.clientes?.map(c => ({
            id: c.IdCliente.toString(),
            nombre: `${c.NOMBRE || ''} ${c.IVA ? `(IVA)` : ''}`.trim()
          })) || [],

          // Ejecutivos: IdEjecutivo, NOMEJECUTIVO
          ejecutivos: datosAPI.ejecutivos?.map(e => ({
            id: e.IdEjecutivo.toString(),
            nombre: e.NOMEJECUTIVO || ''
          })) || [],

          // Monedas: IdMoneda, Moneda
          monedas: datosAPI.monedas?.map(m => ({
            id: m.IdMoneda.toString(),
            nombre: m.Moneda || ''
          })) || [],

          // Aerolíneas: IdAerolinea, NOMAEROLINEA
          aerolineas: datosAPI.aerolineas?.map(a => ({
            id: a.IdAerolinea.toString(),
            nombre: a.NOMAEROLINEA || ''
          })) || [],

          // Agencias: IdAgencia, NOMAGENCIA
          agencias: datosAPI.agencias?.map(a => ({
            id: a.IdAgencia.toString(),
            nombre: a.NOMAGENCIA || ''
          })) || [],

          // Productos: IdProducto, NOMPRODUCTO
          productos: datosAPI.productos?.map(p => ({
            id: p.IdProducto.toString(),
            descripcion: p.NOMPRODUCTO || '',
            codigo: p.NOMPRODUCTO?.substring(0, 10) || p.IdProducto.toString()
          })) || [],

          // Tipo Empaque: IdTipoEmpaque, Descripcion, EquivFull
          tiposEmpaque: datosAPI.tipoEmpaque?.map(t => ({
            id: t.IdTipoEmpaque.toString(),
            descripcion: t.Descripcion || '',
            equivFull: t.EquivFull || 1 // Si no viene el campo, asumimos 1
          })) || [],

          // Unidades: IdUnidades, DescripUnidad
          unidadesFacturacion: datosAPI.unidades?.map(u => ({
            id: u.IdUnidades.toString(),
            nombre: u.DescripUnidad || ''
          })) || [],

          // Predios: IdPredio, NombrePredio
          predios: datosAPI.predios?.map(p => ({
            id: p.IdPredio.toString(),
            nombre: p.NombrePredio || ''
          })) || [],

          // Conductores: IdConductor, NombreConductor, Placas
          conductores: datosAPI.conductores?.map(c => ({
            id: c.IdConductor.toString(),
            nombre: c.NombreConductor || '',
            placas: c.Placas || ''
          })) || [],

          // Ayudantes: IdAyudante, NomAyudante
          ayudantes: datosAPI.ayudantes?.map(a => ({
            id: a.IdAyudante.toString(),
            nombre: a.NomAyudante || ''
          })) || [],

          // Razones sociales ("Empresa Emisora"): IdRazonSocial, Nombre, PorDefecto
          razonesSociales: datosAPI.razonesSociales?.map(r => ({
            id: r.IdRazonSocial.toString(),
            nombre: r.Nombre || '',
            porDefecto: r.PorDefecto === 1 || r.PorDefecto === true
          })) || [],
        };

        setDatosSelect(datosMapeados);

        // Preseleccionar la razón social por defecto para pedidos nuevos
        const razonSocialDefault = razonSocialPorDefecto(datosMapeados.razonesSociales);
        setHeader(prev => ({
          ...prev,
          idRazonSocial: razonSocialDefault ? razonSocialDefault.id : ""
        }));

        setLoadingDatos(false);

      } catch (err) {
        console.error("Error cargando datos:", err);

        // Si falla la API, mostrar mensaje y usar datos mock
        Swal.fire({
          icon: 'warning',
          title: 'API no disponible',
          text: 'Usando datos de ejemplo. La API no respondió.',
          timer: 3000
        });

        // Usar datos mock como fallback
        setDatosSelect(datosMock);
        setLoadingDatos(false);
      }
    }
    cargarDatos();
  }, []);

  // --------------------------------------------------------------
  // Depuración: Monitorear cambios en empaques
  // --------------------------------------------------------------
  useEffect(() => {
    console.log("Estado actual de empaques:", empaques);
    console.log("Descripciones por producto:",
      empaques.flatMap((emp, empIdx) =>
        emp.items?.map((item, itemIdx) => ({
          empaque: empIdx + 1,
          producto: itemIdx + 1,
          descripcion: item.descripcion || "SIN DESCRIPCIÓN",
          esBouquet: item.esBouquet,
          tieneProducto: !!item.producto
        })) || []
      )
    );
  }, [empaques]);

  // --------------------------------------------------------------
  // Manejo de cambios en encabezado
  // --------------------------------------------------------------
  function handleHeaderChange(field, value) {
    const updatedHeader = { ...header, [field]: value };

    // Si se cambia el check de IVA, recalcular IVA y total
    if (field === 'tieneIVA') {
      const valorVenta = Number(updatedHeader.valorVenta) || 0;
      const iva = value ? valorVenta * 0.19 : 0;
      const totalVenta = valorVenta + iva;

      updatedHeader.iva = iva.toString();
      updatedHeader.totalVenta = totalVenta.toString();
    }

    // Si se cambia el valor de venta, recalcular IVA y total si aplica
    if (field === 'valorVenta') {
      const valorVenta = Number(value) || 0;
      const iva = updatedHeader.tieneIVA ? valorVenta * 0.19 : 0;
      const totalVenta = valorVenta + iva;

      updatedHeader.iva = iva.toString();
      updatedHeader.totalVenta = totalVenta.toString();
    }

    setHeader(updatedHeader);
  }

  // --------------------------------------------------------------
  // NUEVO: Manejo de cambios en empaques
  // --------------------------------------------------------------
  function handleEmpaquesChange(nuevosEmpaques) {
    console.log("Nuevos empaques recibidos:", nuevosEmpaques);
    setEmpaques(nuevosEmpaques);

    // Calcular totales del encabezado basado en los empaques
    let totalPiezas = 0;
    let totalFulles = 0; // <-- NUEVO: Total de fulles calculados
    let totalTallos = 0;
    let valorVenta = 0;

    nuevosEmpaques.forEach(empaque => {
      // Sumar cantidad de empaques físicos
      const cantidadEmpaques = Number(empaque.cantidadEmpaque) || 0;
      totalPiezas += cantidadEmpaques;

      // Calcular fulles según equivalencia del tipo de empaque
      const tipoEmpaque = datosSelect.tiposEmpaque.find(t => t.id === empaque.tipoEmpaque);
      const equivFull = tipoEmpaque?.equivFull || 1;
      totalFulles += cantidadEmpaques * equivFull;

      // Sumar totales de todos los items dentro del empaque
      if (empaque.items && empaque.items.length > 0) {
        empaque.items.forEach(item => {
          totalTallos += Number(item.totTallosRegistro) || 0;
          valorVenta += Number(item.valorRegistro) || 0;
        });
      }
    });

    // Calcular IVA y total
    const iva = header.tieneIVA ? valorVenta * 0.19 : 0;
    const totalVenta = valorVenta + iva;

    setHeader(prev => ({
      ...prev,
      totalPiezas: totalPiezas.toString(),
      equivalenciaFulles: totalFulles.toString(), // <-- NUEVO: Usar totalFulles calculado
      totalTallos: totalTallos.toString(),
      valorVenta: valorVenta.toString(),
      iva: iva.toString(),
      totalVenta: totalVenta.toString()
    }));
  }

  // --------------------------------------------------------------
  // Validaciones generales
  // --------------------------------------------------------------
  function validateAll() {
    // Validar encabezado
    if (!header.fechaSolicitud) {
      headerRefs.fechaSolicitud.current?.focus();
      Swal.fire("Error", "La fecha de solicitud es obligatoria.", "warning");
      return false;
    }

    if (!header.fechaEntrega) {
      headerRefs.fechaEntrega.current?.focus();
      Swal.fire("Error", "La fecha de entrega es obligatoria.", "warning");
      return false;
    }

    if (!header.cliente) {
      headerRefs.cliente.current?.focus();
      Swal.fire("Error", "El cliente es obligatorio.", "warning");
      return false;
    }

    if (!header.ejecutivo) {
      headerRefs.ejecutivo.current?.focus();
      Swal.fire("Error", "El ejecutivo es obligatorio.", "warning");
      return false;
    }

    // Validar empaques
    if (!empaques || empaques.length === 0) {
      Swal.fire("Error", "Debe agregar al menos un empaque al pedido.", "warning");
      return false;
    }

    // Validar que cada empaque tenga al menos un item
    for (let i = 0; i < empaques.length; i++) {
      const emp = empaques[i];

      if (!emp.tipoEmpaque) {
        Swal.fire("Error", `Empaque ${i + 1}: El tipo de empaque es obligatorio.`, "warning");
        return false;
      }

      if (!emp.cantidadEmpaque || Number(emp.cantidadEmpaque) <= 0) {
        Swal.fire("Error", `Empaque ${i + 1}: La cantidad de empaques debe ser mayor que cero.`, "warning");
        return false;
      }

      if (!emp.items || emp.items.length === 0) {
        Swal.fire("Error", `Empaque ${i + 1}: Debe contener al menos un producto.`, "warning");
        return false;
      }

      // Validar items dentro del empaque
      for (let j = 0; j < emp.items.length; j++) {
        const item = emp.items[j];

        if (!item.producto) {
          Swal.fire("Error", `Empaque ${i + 1}, Producto ${j + 1}: Producto es obligatorio.`, "warning");
          return false;
        }

        // NUEVO: Validar descripción
        if (!item.descripcion || item.descripcion.trim() === '') {
          Swal.fire("Error", `Empaque ${i + 1}, Producto ${j + 1}: Descripción es obligatoria.`, "warning");
          return false;
        }

        if (item.esBouquet) {
          // Validar bouquets
          if (!item.cantidadBouquets || Number(item.cantidadBouquets) <= 0) {
            Swal.fire("Error", `Empaque ${i + 1}, Bouquet ${j + 1}: Cantidad de bouquets debe ser mayor que cero.`, "warning");
            return false;
          }

          // Validar que tallos por bouquet coincida con receta
          if (item.receta && item.receta.length > 0) {
            const sumaReceta = item.receta.reduce((sum, ing) => sum + (Number(ing.tallosPorBouquet) || 0), 0);
            const tallosBouquet = Number(item.tallosRamo) || 0;

            if (sumaReceta !== tallosBouquet) {
              Swal.fire({
                icon: 'warning',
                title: 'Validación de receta',
                html: `Empaque ${i + 1}, Bouquet ${j + 1}:<br>
                       La suma de la receta (${sumaReceta} tallos) no coincide con los tallos por bouquet (${tallosBouquet} tallos).<br>
                       ¿Desea continuar de todos modos?`,
                showCancelButton: true,
                confirmButtonText: 'Sí, continuar',
                cancelButtonText: 'Corregir'
              }).then((result) => {
                if (!result.isConfirmed) {
                  return false;
                }
              });
            }

          }

          if (!item.precioVenta || Number(item.precioVenta) <= 0) {
            Swal.fire("Error", `Empaque ${i + 1}, Bouquet ${j + 1}: Precio de venta debe ser mayor que cero.`, "warning");
            return false;
          }
        } else {
          // Validar productos simples
          if (!item.cantidadEmpaque || Number(item.cantidadEmpaque) <= 0) {
            Swal.fire("Error", `Empaque ${i + 1}, Producto ${j + 1}: Cantidad de empaque debe ser mayor que cero.`, "warning");
            return false;
          }

          if (!item.precioVenta || Number(item.precioVenta) <= 0) {
            Swal.fire("Error", `Empaque ${i + 1}, Producto ${j + 1}: Precio de venta debe ser mayor que cero.`, "warning");
            return false;
          }
        }
      }
    }

    return true;
  }

  function validarPedidoCompleto() {
    const errores = [];

    // ========== 1. ENCABEZADO ==========
    if (!header.cliente) errores.push("Cliente es obligatorio");
    if (!header.ejecutivo) errores.push("Ejecutivo es obligatorio");
    if (!header.fechaSolicitud) errores.push("Fecha de solicitud es obligatoria");
    if (!header.fechaEntrega) errores.push("Fecha de entrega es obligatoria");
    if (!header.moneda) errores.push("Moneda es obligatoria");
    // "Empresa Emisora" es obligatoria SOLO cuando la funcionalidad existe
    // (cliente AllSeason). Para otros clientes el API devuelve lista vacía y no aplica.
    if (datosSelect.razonesSociales.length > 0 && !header.idRazonSocial) {
      errores.push("Empresa emisora es obligatoria");
    }

    // TRM es obligatorio y mayor a 0
    const trmValue = parseFloat(header.trm);
    if (!header.trm || isNaN(trmValue) || trmValue <= 0) {
      errores.push("TRM es obligatorio y debe ser mayor a 0");
    }

    // ========== 2. EMPAQUES ==========
    if (empaques.length === 0) {
      errores.push("Debe agregar al menos un empaque");
      return errores;
    }

    empaques.forEach((empaque, empIndex) => {
      const numEmpaque = empIndex + 1;

      // Validar empaque
      if (!empaque.tipoEmpaque) {
        errores.push(`Empaque ${numEmpaque}: Tipo de empaque es obligatorio`);
      }

      const cantidadEmpaque = parseInt(empaque.cantidadEmpaque);
      if (!empaque.cantidadEmpaque || isNaN(cantidadEmpaque) || cantidadEmpaque <= 0) {
        errores.push(`Empaque ${numEmpaque}: Cantidad de empaques debe ser mayor a 0`);
      }

      // Validar productos en el empaque
      if (!empaque.items || empaque.items.length === 0) {
        errores.push(`Empaque ${numEmpaque}: Debe contener al menos un producto`);
      } else {
        empaque.items.forEach((item, itemIndex) => {
          const numProducto = itemIndex + 1;

          // ========== VALIDACIONES PARA TODOS LOS PRODUCTOS ==========

          // Producto obligatorio
          if (!item.producto) {
            errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Producto es obligatorio`);
          }

          // NUEVO: Descripción obligatoria
          if (!item.descripcion || item.descripcion.trim() === '') {
            errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Descripción es obligatoria`);
          }

          // Unidad de facturación obligatoria
          if (!item.unidadFacturacion) {
            errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Unidad de facturación es obligatoria`);
          }

          // Predio NO es obligatorio (se envía 0 si no hay)
          // No validamos predio

          // Precio obligatorio y mayor a 0
          const precioVenta = parseFloat(item.precioVenta);
          if (!item.precioVenta || isNaN(precioVenta) || precioVenta <= 0) {
            errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Precio de venta debe ser mayor a 0`);
          }

          // ========== VALIDACIONES ESPECÍFICAS POR TIPO ==========

          if (item.esBouquet) {
            // ========== VALIDACIONES PARA BOUQUETS ==========

            // Cantidad de bouquets obligatoria
            const cantidadBouquets = parseInt(item.cantidadBouquets);
            if (!item.cantidadBouquets || isNaN(cantidadBouquets) || cantidadBouquets <= 0) {
              errores.push(`Empaque ${numEmpaque}, Bouquet ${numProducto}: Cantidad de bouquets debe ser mayor a 0`);
            }

            // Validar que tallos por bouquet sea mayor a 0
            const tallosBouquet = parseInt(item.tallosRamo);
            if (!item.tallosRamo || isNaN(tallosBouquet) || tallosBouquet <= 0) {
              errores.push(`Empaque ${numEmpaque}, Bouquet ${numProducto}: Tallos por bouquet debe ser mayor a 0`);
            }

            // Validar receta
            if (!item.receta || item.receta.length === 0) {
              errores.push(`Empaque ${numEmpaque}, Bouquet ${numProducto}: La receta debe tener al menos un ingrediente`);
            } else {
              // Validar cada ingrediente
              item.receta.forEach((ingrediente, ingIndex) => {
                const numIng = ingIndex + 1;

                if (!ingrediente.producto) {
                  errores.push(`Empaque ${numEmpaque}, Bouquet ${numProducto}, Ingrediente ${numIng}: Producto es obligatorio`);
                }
                if (!ingrediente.variedad) {
                  errores.push(`Empaque ${numEmpaque}, Bouquet ${numProducto}, Ingrediente ${numIng}: Variedad es obligatoria`);
                }

                const tallosPorBouquet = parseInt(ingrediente.tallosPorBouquet);
                if (!ingrediente.tallosPorBouquet || isNaN(tallosPorBouquet) || tallosPorBouquet <= 0) {
                  errores.push(`Empaque ${numEmpaque}, Bouquet ${numProducto}, Ingrediente ${numIng}: Tallos por bouquet debe ser mayor a 0`);
                }
              });

              // Validar que suma de receta coincida con tallos por bouquet
              const sumaReceta = item.receta.reduce((sum, ing) => {
                const tallos = parseInt(ing.tallosPorBouquet);
                return sum + (isNaN(tallos) ? 0 : tallos);
              }, 0);

              if (sumaReceta !== tallosBouquet) {
                errores.push(`Empaque ${numEmpaque}, Bouquet ${numProducto}: La suma de la receta (${sumaReceta} tallos) no coincide con los tallos por bouquet (${tallosBouquet} tallos)`);
              }
            }

          } else {
            // ========== VALIDACIONES PARA PRODUCTOS SIMPLES ==========

            // Variedad obligatoria para productos simples
            if (!item.variedad) {
              errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Variedad es obligatoria`);
            }

            // Grado obligatorio para productos simples
            if (!item.grado) {
              errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Grado es obligatorio`);
            }

            // Tallos por ramo obligatorio
            const tallosRamo = parseInt(item.tallosRamo);
            if (!item.tallosRamo || isNaN(tallosRamo) || tallosRamo <= 0) {
              errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Tallos por ramo debe ser mayor a 0`);
            }

            // Ramos por caja obligatorio
            const ramosCaja = parseInt(item.ramosCaja);
            if (!item.ramosCaja || isNaN(ramosCaja) || ramosCaja <= 0) {
              errores.push(`Empaque ${numEmpaque}, Producto ${numProducto}: Ramos por caja debe ser mayor a 0`);
            }
          }
        });
      }
    });

    return errores;
  }

  // EN Pedidos.jsx, AÑADE esta función después de validarPedidoCompleto (antes de handleSave)

  function prepararDatosParaGuardar() {
    console.log("Preparando datos para guardar...");

    // 1. ENCABEZADO - Convertir a formato de tabla SAS_EncabPedido
    const encabezadoData = {
      IdCliente: parseInt(header.cliente) || 0,
      IdEjecutivo: parseInt(header.ejecutivo) || 0,
      FechaSolicitud: header.fechaSolicitud || '',
      FechaEntrega: header.fechaEntrega || '',
      IdMoneda: parseInt(header.moneda) || 0,  // ← CAMBIAR de string a integer
      TRM: parseFloat(header.trm) || 0,
      PO_Cliente: header.poCodeEncab || '',
      Observaciones: header.observaciones || '',
      AWB: header.guiaMaster || '',
      AWB_HIJA: header.guiaHija || '',
      AWB_NIETA: header.guiaNieta || '',
      IdAerolinea: header.aerolinea ? parseInt(header.aerolinea) : 0,  // ← 0 en lugar de null
      IdAgencia: header.agencia ? parseInt(header.agencia) : 0,        // ← 0 en lugar de null
      PuertoSalida: header.puertoSalida || '',
      IVA: header.tieneIVA ? 1 : 0,
      // FIX: al EDITAR un pedido ya existente se debe conservar su estado real
      // (ej. Planillado/Facturado). Antes se enviaba siempre "Pendiente" y la
      // edición devolvía el pedido a Pendiente.
      Estado: header.estadoPedido || "Pendiente",
      // Razón social ("Empresa Emisora") — 0 si no aplica
      IdRazonSocial: header.idRazonSocial ? parseInt(header.idRazonSocial) : 0,
      // Si no es nuevo, incluir el ID del pedido
      ...(header.noPedido !== "PED-000000" && {
        IdEncabPedido: parseInt(header.noPedido.replace("PED-", ""))
      })
    };

    console.log("Encabezado preparado:", encabezadoData);

    // 2. EMPAQUES - Preparar estructura jerárquica
    const empaquesData = empaques.map((empaque, empIndex) => {
      console.log(`Procesando empaque ${empIndex + 1}:`, empaque);

      // Datos para SAS_DetEmpaque
      const datosEmpaque = {
        IdTipoEmpaque: parseInt(empaque.tipoEmpaque) || 0,
        Cantidad: parseInt(empaque.cantidadEmpaque) || 1,
        PO_Empaque: empaque.poCodeEmpaque || ''
      };

      // Productos dentro del empaque
      const productosData = empaque.items.map((item, itemIndex) => {
        console.log(`  Procesando producto ${itemIndex + 1}:`, item);

        // Datos para SAS_DetProducto
        const datosProducto = {
          IdProducto: parseInt(item.producto) || 0,
          IdVariedad: item.variedad ? parseInt(item.variedad) : 0,
          IdGrado: item.grado ? parseInt(item.grado) : 0,
          IdUnidad: parseInt(item.unidadFacturacion) || 0,
          IdPredio: item.predio ? parseInt(item.predio) : 0,
          Tallos_Ramo: parseInt(item.tallosRamo) || 0,
          // ✅ CAMBIO CRÍTICO: Para bouquets usar cantidadBouquets, para productos normales usar ramosCaja
          Ramos_Caja: item.esBouquet ? parseInt(item.cantidadBouquets) || 1 : parseInt(item.ramosCaja) || 0,
          Precio_Venta: parseFloat(item.precioVenta) || 0,
          // NUEVO: Incluir la descripción del frontend
          Descripcion: item.descripcion || (item.esBouquet ? "Bouquet personalizado" : "")
        };

        // Si es bouquet, preparar receta para SAS_DetReceta
        let recetaData = [];
        if (item.esBouquet && item.receta && item.receta.length > 0) {
          recetaData = item.receta.map((ingrediente, ingIndex) => {
            return {
              IdProducto: parseInt(ingrediente.producto) || 0,
              IdVariedad: parseInt(ingrediente.variedad) || 0,
              Cantidad: parseInt(ingrediente.tallosPorBouquet) || 0,
              // NUEVO: Incluir descripción de ingredientes si aplica
              Descripcion: ingrediente.descripcion || ""
            };
          });

          console.log(`    Receta con ${recetaData.length} ingredientes`);
        }

        return {
          producto: datosProducto,
          receta: recetaData
        };
      });

      return {
        empaque: datosEmpaque,
        productos: productosData
      };
    });

    console.log("Empaques preparados:", empaquesData);

    // 3. ESTRUCTURA FINAL PARA ENVIAR
    const datosCompletos = {
      encabezado: encabezadoData,
      empaques: empaquesData
    };

    console.log("Datos completos preparados:", datosCompletos);
    console.log("Descripciones de productos:",
      datosCompletos.empaques.flatMap(emp =>
        emp.productos.map(p => ({
          productoId: p.producto.IdProducto,
          descripcion: p.producto.Descripcion,
          esBouquet: p.producto.Descripcion?.includes("Bouquet") || false
        }))
      )
    );
    return datosCompletos;
  }

  // --------------------------------------------------------------
  // Guardar pedido
  // --------------------------------------------------------------
  async function handleSave() {
    console.log("Iniciando validación del pedido...");

    // Determinar si es guardar nuevo o actualizar
    const esNuevo = header.noPedido === "PED-000000";
    console.log("Es nuevo pedido?", esNuevo);
    // 1. Ejecutar validación completa
    const errores = validarPedidoCompleto();

    // 2. Si hay errores, mostrarlos
    if (errores.length > 0) {
      console.log("Errores encontrados:", errores);

      Swal.fire({
        icon: 'error',
        title: 'Errores de validación',
        html: `
        <div class="text-left">
          <p class="font-semibold mb-2">Por favor corrija los siguientes errores:</p>
          <div class="max-h-60 overflow-y-auto">
            <ul class="list-disc pl-5 space-y-1">
              ${errores.map(error => `<li class="text-sm">${error}</li>`).join('')}
            </ul>
          </div>
          <p class="text-xs text-gray-500 mt-3">Total de errores: ${errores.length}</p>
        </div>
      `,
        confirmButtonText: 'Entendido',
        width: '500px'
      });

      return; // Detener el proceso
    }

    // 2.5 Aviso NO bloqueante: ¿los precios del detalle concuerdan con la moneda?
    //     Solo advierte; el usuario decide si continúa (ver utils/monedaPrecios.js).
    //     El nombre de la moneda se resuelve del select por Id; si el encabezado
    //     todavía trae la etiqueta por defecto ("USD"), se usa como nombre.
    const monedaId = String(header.moneda ?? "");
    const nombreMonedaEncabezado =
      header.monedaNombre ||
      datosSelect.monedas.find((m) => String(m.id) === monedaId)?.nombre ||
      (/[a-z]/i.test(monedaId) ? monedaId : "");

    const avisoMoneda = analizarConcordanciaMoneda({
      monedaNombre: nombreMonedaEncabezado,
      precios: extraerPreciosDeEmpaques(empaques, "precioVenta"),
      contexto: "pedido",
    });

    if (avisoMoneda.alerta) {
      const respuestaAviso = await Swal.fire({
        icon: "warning",
        title: "Posible inconsistencia entre la moneda y los precios",
        html: htmlAlertaMonedaPrecios(avisoMoneda),
        showCancelButton: true,
        confirmButtonText: "Continuar de todos modos",
        cancelButtonText: "Revisar precios",
        width: "560px",
      });

      if (!respuestaAviso.isConfirmed) {
        console.log("Guardado cancelado por aviso de moneda/precios:", avisoMoneda.motivo);
        return;
      }
    }

    console.log("Validación pasada. Preparando datos...");

    // 3. Preparar datos para el backend
    const datosParaGuardar = prepararDatosParaGuardar();

    // 4. Mostrar confirmación con vista previa
    Swal.fire({
      title: '¿Guardar pedido?',
      html: `
      <div class="text-left">
        <p class="font-medium mb-2">Se guardarán los siguientes datos:</p>
        <div class="text-xs space-y-1 max-h-60 overflow-y-auto">
          <p><strong>Cliente ID:</strong> ${datosParaGuardar.encabezado.IdCliente}</p>
          <p><strong>Ejecutivo ID:</strong> ${datosParaGuardar.encabezado.IdEjecutivo}</p>
          <p><strong>Fechas:</strong> ${datosParaGuardar.encabezado.FechaSolicitud} → ${datosParaGuardar.encabezado.FechaEntrega}</p>
          <p><strong>Empaques:</strong> ${datosParaGuardar.empaques.length}</p>
          <p><strong>Total productos:</strong> ${datosParaGuardar.empaques.reduce((sum, emp) => sum + emp.productos.length, 0)}</p>
          <p><strong>Descripciones incluidas:</strong> ${datosParaGuardar.empaques.flatMap(emp =>
        emp.productos.map(p => p.producto.Descripcion || 'Sin descripción')
      ).filter(Boolean).length}</p>
        </div>
        <p class="text-xs text-gray-500 mt-3">Revise la consola para ver todos los datos.</p>
      </div>
    `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, guardar',
      cancelButtonText: 'Cancelar',
      width: '500px'
    }).then((result) => {
      if (result.isConfirmed) {
        // 5. Iniciar proceso de guardado real
        iniciarGuardado(datosParaGuardar);
      }
    });
  }

  async function iniciarGuardado(datosParaGuardar) {
    setGuardando(true);

    try {
      // Mostrar loading
      Swal.fire({
        title: "Enviando al servidor...",
        text: "Guardando pedido en la base de datos",
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      // 1. Llamar al servicio real
      console.log("Llamando a guardarPedidoCompleto...");
      console.log("Datos para guardar (incluyendo descripciones):", datosParaGuardar);
      console.log("Descripciones de productos:",
        datosParaGuardar.empaques.flatMap(emp =>
          emp.productos.map(p => ({
            productoId: p.producto.IdProducto,
            descripcion: p.producto.Descripcion
          }))
        )
      );

      const resultado = await guardarPedidoCompleto(datosParaGuardar);
      console.log("Resultado del servidor:", resultado);

      if (resultado.success) {
        // 2. Actualizar estado con respuesta real
        const nuevoNumero = `PED-${String(resultado.idEncabPedido).padStart(6, "0")}`;

        setHeader(prev => ({
          ...prev,
          noPedido: nuevoNumero,
          estadoPedido: "Pendiente"
        }));

        // 3. Mostrar éxito con datos reales
        Swal.fire({
          icon: 'success',
          title: '¡Pedido Guardado!',
          html: `
          <div class="text-center">
            <p class="font-semibold text-lg">${nuevoNumero}</p>
            <div class="mt-3 text-sm text-left bg-green-50 p-3 rounded border border-green-200">
              <p class="font-medium text-green-800">✓ Guardado en base de datos</p>
              <p class="mt-2"><strong>ID Pedido:</strong> ${resultado.idEncabPedido}</p>
              <p><strong>Fecha registro:</strong> ${resultado.fechaRegistro || new Date().toLocaleString()}</p>
              <p><strong>Mensaje:</strong> ${resultado.message}</p>
              <p><strong>Descripciones guardadas:</strong> ${datosParaGuardar.empaques.flatMap(emp =>
            emp.productos.map(p => p.producto.Descripcion || 'Sin descripción')
          ).filter(Boolean).length}</p>
            </div>
            <p class="text-xs text-gray-500 mt-3">Puede continuar trabajando con este pedido.</p>
          </div>
        `,
          confirmButtonText: 'Aceptar',
          width: '500px'
        });

      } else {
        // 4. Manejar error del servidor
        throw new Error(resultado.message || "Error desconocido del servidor");
      }

      setGuardando(false);

    } catch (err) {
      console.error("Error en el proceso de guardado:", err);

      // Mostrar error específico
      let mensajeError = err.message;
      if (err.message.includes("Failed to fetch")) {
        mensajeError = "No se pudo conectar con el servidor. Verifique la conexión.";
      } else if (err.message.includes("404")) {
        mensajeError = "Servicio no encontrado. Verifique la URL del API.";
      } else if (err.message.includes("Descripcion") || err.message.includes("descripción")) {
        mensajeError = "Error relacionado con las descripciones de productos. Verifique que todos los campos de descripción estén completos.";
      }

      Swal.fire({
        icon: 'error',
        title: 'Error al guardar',
        html: `
        <div class="text-left">
          <p class="font-medium">${mensajeError}</p>
          <div class="mt-3 p-2 bg-red-50 border border-red-200 rounded text-xs">
            <p><strong>Detalles:</strong></p>
            <p class="mt-1">${err.message}</p>
            <p class="mt-2 text-gray-600">Revise la consola para más información.</p>
          </div>
          <p class="text-xs text-gray-500 mt-3">Los datos no se han perdido. Puede intentar nuevamente.</p>
        </div>
      `,
        confirmButtonText: 'Entendido',
        width: '500px'
      });

      setGuardando(false);
    }
  }

  // --------------------------------------------------------------
  // Nuevo pedido
  // --------------------------------------------------------------
  function handleNew() {
    Swal.fire({
      title: '¿Nuevo pedido?',
      text: "Se perderán los cambios no guardados",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Sí, nuevo pedido',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        const razonSocialDefault = razonSocialPorDefecto(datosSelect.razonesSociales);
        setHeader({
          noPedido: `PED-000000`,
          idRazonSocial: razonSocialDefault ? razonSocialDefault.id : "",
          cliente: "",
          ejecutivo: "",
          fechaSolicitud: todayISODate(),
          fechaEntrega: "",
          moneda: "USD",
          monedaNombre: "",
          trm: "",
          poCodeEncab: "",
          observaciones: "",
          guiaMaster: "",
          guiaHija: "",
          guiaNieta: "",
          aerolinea: "",
          agencia: "",
          puertoSalida: "",
          estadoPedido: "Pendiente",
          anulado: false,
          noInvoice: "0",
          noEtiqueta: "0",
          noPlanilla: "0",
          noFito: "0",
          totalPiezas: "0",
          equivalenciaFulles: "0",
          totalTallos: "0",
          valorVenta: "0",
          tieneIVA: false,
          iva: "0",
          totalVenta: "0",
        });
        setEmpaques([]);

        Swal.fire(
          '¡Listo!',
          'Nuevo pedido creado',
          'success'
        );
      }
    });
  }

  // --------------------------------------------------------------
  // Buscar pedidos (mock temporal)
  // --------------------------------------------------------------
  function handleOpenModal() {
    Swal.fire({
      icon: 'info',
      title: 'Búsqueda de pedidos',
      text: 'Funcionalidad en desarrollo. Próximamente disponible.',
      timer: 3000
    });
  }

  // --------------------------------------------------------------
  // Exportar a Excel (nueva funcionalidad)
  // --------------------------------------------------------------
  function handleExportExcel() {
    if (!header.noPedido || header.noPedido === "PED-000000") {
      Swal.fire("Aviso", "No hay pedido para exportar.", "info");
      return;
    }

    // Preparar datos para exportación
    const datosExportacion = {
      encabezado: header,
      empaques: empaques,
      fechaExportacion: new Date().toLocaleDateString('es-CO'),
      totales: {
        piezas: header.totalPiezas,
        fulles: header.equivalenciaFulles,
        tallos: header.totalTallos,
        valor: header.valorVenta,
        iva: header.iva,
        total: header.totalVenta
      }
    };

    console.log("Datos para exportar a Excel:", datosExportacion);
    console.log("Descripciones en exportación:",
      empaques.flatMap((emp, empIdx) =>
        emp.items?.map((item, itemIdx) => ({
          empaque: empIdx + 1,
          producto: itemIdx + 1,
          descripcion: item.descripcion || "Sin descripción",
          precio: item.precioVenta,
          total: item.valorRegistro
        })) || []
      )
    );

    // Simular exportación a Excel
    Swal.fire({
      icon: 'info',
      title: 'Exportar a Excel',
      html: `
        <div class="text-left">
          <p>Se prepararán los datos para exportar:</p>
          <ul class="list-disc pl-5 mt-2 space-y-1">
            <li><strong>Pedido:</strong> ${header.noPedido}</li>
            <li><strong>Empaques:</strong> ${empaques.length}</li>
            <li><strong>Productos totales:</strong> ${empaques.reduce((sum, emp) => sum + (emp.items?.length || 0), 0)}</li>
            <li><strong>Valor total:</strong> $${parseFloat(header.totalVenta).toLocaleString('es-CO')}</li>
          </ul>
          <p class="mt-3 text-sm text-gray-600">Los datos están listos en consola para integración con API de exportación.</p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Generar Excel',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        Swal.fire({
          icon: 'success',
          title: 'Excel generado',
          text: 'Archivo listo para descargar (simulación)',
          timer: 2000
        });
      }
    });
  }

  const handleSeleccionarPedido = async (pedido) => {
    try {
      setCargandoPedido(true);

      // Obtener datos completos del pedido
      const res = await getPedidoEspecifico(pedido.idPedido);

      if (res.success) {
        const datosPedido = res.pedido;

        // 1. Actualizar encabezado
        const headerData = datosPedido.header;

        // Primero establecer el encabezado básico
        const razonSocialDefault = razonSocialPorDefecto(datosSelect.razonesSociales);
        const nuevoHeader = {
          noPedido: headerData.NumeroPedido || `PED-${String(headerData.IdEncabPedido).padStart(6, "0")}`,
          idRazonSocial: headerData.IdRazonSocial
            ? String(headerData.IdRazonSocial)
            : (razonSocialDefault ? razonSocialDefault.id : ""),
          cliente: String(headerData.IdCliente),
          ejecutivo: String(headerData.IdEjecutivo),
          fechaSolicitud: headerData.FechaSolicitud || todayISODate(),
          fechaEntrega: headerData.FechaEntrega || "",
          moneda: String(headerData.IdMoneda),
          monedaNombre: headerData.MonedaNombre || "",
          trm: String(headerData.TRM || ""),
          poCodeEncab: headerData.PO_Cliente || "",
          observaciones: headerData.Observaciones || "",
          guiaMaster: headerData.AWB || "",
          guiaHija: headerData.AWB_HIJA || "",
          guiaNieta: headerData.AWB_NIETA || "",
          aerolinea: String(headerData.IdAerolinea || ""),
          agencia: String(headerData.IdAgencia || ""),
          puertoSalida: headerData.PuertoSalida || "",
          estadoPedido: headerData.Estado || "Pendiente",
          anulado: headerData.Anulado === 1,
          noInvoice: String(headerData.Factura || "0"),
          noEtiqueta: "0",
          noPlanilla: String(headerData.NoPlanilla || "0"),
          noFito: String(headerData.NoFito || "0"),
          totalPiezas: "0", // Se calcularán después
          equivalenciaFulles: "0", // Se calcularán después
          totalTallos: "0", // Se calcularán después
          valorVenta: String(headerData.ValorTotal || "0"),
          tieneIVA: headerData.IVA === 1,
          iva: String(headerData.TotalIVA || "0"),
          totalVenta: String(headerData.TotalGeneral || "0"),
        };

        setHeader(nuevoHeader);

        // 2. Actualizar el estado de documentos con los datos reales del pedido
        const nuevosDocumentos = {
          factura: {
            numero: headerData.Factura ? `FACT-${String(headerData.Factura).padStart(6, "0")}` : "",
            fecha: headerData.FechaFactura || "",
            generado: !!headerData.Factura
          },
          planilla: {
            numero: headerData.NoPlanilla ? `PLAN-${String(headerData.NoPlanilla).padStart(4, "0")}` : "",
            fecha: headerData.FechaPlanilla || "",
            generado: !!headerData.NoPlanilla
          },
          etiqueta: {
            numero: headerData.NoEtiqueta ? `ETIQ-${String(headerData.NoEtiqueta).padStart(6, "0")}` : "",
            fecha: headerData.FechaEtiqueta || "",
            generado: !!headerData.NoEtiqueta
          },
          fitosanitario: {
            numero: headerData.NoFito ? `FITO-${String(headerData.NoFito).padStart(6, "0")}` : "",
            fecha: headerData.FechaFito || "",
            generado: !!headerData.NoFito
          }
        };

        console.log("Actualizando documentos con:", nuevosDocumentos);
        setDocumentos(nuevosDocumentos);

        // 3. Transformar empaques al formato que espera el componente
        const empaquesTransformados = datosPedido.empaques.map(empaque => {
          // Calcular fulles según equivalencia del tipo de empaque
          const tipoEmpaqueObj = datosSelect.tiposEmpaque.find(t => t.id === String(empaque.tipoEmpaque));
          const equivFull = tipoEmpaqueObj?.equivFull || 1;
          const cantidadEmpaques = Number(empaque.cantidadEmpaque) || 0;
          const fullesEmpaque = cantidadEmpaques * equivFull;

          // Calcular totales de este empaque
          let totalTallosEmpaque = 0;
          let valorTotalEmpaque = 0;

          const itemsTransformados = empaque.items.map(item => {
            // Convertir valores a números para cálculos
            const tallosRamo = Number(item.tallosRamo) || 0;
            const ramosCaja = Number(item.ramosCaja) || 0;
            //const cantidadBouquets = Number(item.cantidadBouquets) || 1;
            const cantidadBouquets = Number(item.ramosCaja) || 1;
            const precioVenta = parseFloat(String(item.precioVenta || "0").replace(/,/g, '.')) || 0;

            // Calcular totales del item
            let tallosCaja = 0;
            let totTallosRegistro = 0;
            let valorRegistro = 0;

            if (item.esBouquet) {
              tallosCaja = tallosRamo;
              totTallosRegistro = tallosRamo * cantidadBouquets * cantidadEmpaques;

              const unidad = datosSelect.unidadesFacturacion.find(u => u.id === String(item.unidadFacturacion));
              if (unidad?.nombre === "Stem/Tallo") {
                valorRegistro = totTallosRegistro * precioVenta;
              } else {
                valorRegistro = cantidadBouquets * cantidadEmpaques * precioVenta;
              }
            } else {
              // Para productos simples
              tallosCaja = tallosRamo * ramosCaja;
              totTallosRegistro = tallosCaja * cantidadEmpaques;

              const unidad = datosSelect.unidadesFacturacion.find(u => u.id === String(item.unidadFacturacion));
              if (unidad?.nombre === "Stem/Tallo") {
                valorRegistro = totTallosRegistro * precioVenta;
              } else if (unidad?.nombre === "Bunch/Ramo" || unidad?.nombre === "Bouquet" || unidad?.nombre === "Consumer/Bunch") {
                // ✅ CORRECCIÓN: Si es bouquet, usar cantidadBouquets en lugar de ramosCaja
                if (item.esBouquet) {
                  const cantidadBouquets = Number(item.cantidadBouquets) || Number(ramosCaja) || 1;
                  valorRegistro = cantidadEmpaques * cantidadBouquets * precioVenta;
                } else {
                  valorRegistro = cantidadEmpaques * ramosCaja * precioVenta;
                }
              } else {
                valorRegistro = totTallosRegistro * precioVenta;
              }
            }

            // Sumar al total del empaque
            totalTallosEmpaque += totTallosRegistro;
            valorTotalEmpaque += valorRegistro;

            return {
              id: `${item.id}_${Date.now()}`,
              producto: String(item.producto),
              variedad: String(item.variedad || ""),
              grado: String(item.grado || ""),
              descripcion: item.descripcion || "",
              unidadFacturacion: String(item.unidadFacturacion),
              tallosRamo: tallosRamo,
              ramosCaja: ramosCaja,
              precioVenta: String(item.precioVenta || 0),
              totTallosRegistro: totTallosRegistro, // ¡CALCULADO!
              valorRegistro: valorRegistro, // ¡CALCULADO!
              predio: String(item.predio || ""),
              esBouquet: item.esBouquet || false,
              cantidadBouquets: cantidadBouquets,
              receta: item.receta?.map(ing => ({
                id: `${ing.id}_${Date.now()}`,
                producto: String(ing.producto),
                variedad: String(ing.variedad),
                tallosPorBouquet: ing.tallosPorBouquet,
                descripcion: `${ing.nombreProducto} ${ing.nombreVariedad}`
              })) || []
            };
          });

          return {
            id: `${empaque.id}_${Date.now()}`,
            tipoEmpaque: String(empaque.tipoEmpaque),
            cantidadEmpaque: cantidadEmpaques,
            poCodeEmpaque: empaque.poCodeEmpaque || "",
            items: itemsTransformados,
            totalTallosEmpaque: totalTallosEmpaque, // ¡CALCULADO!
            valorTotalEmpaque: valorTotalEmpaque, // ¡CALCULADO!
            fullesEmpaque: fullesEmpaque // ¡CALCULADO!
          };
        });

        // 3. Calcular totales generales del encabezado
        let totalPiezas = 0;
        let totalFulles = 0;
        let totalTallos = 0;
        let valorVenta = 0;

        empaquesTransformados.forEach(empaque => {
          totalPiezas += Number(empaque.cantidadEmpaque) || 0;
          totalFulles += empaque.fullesEmpaque || 0;
          totalTallos += empaque.totalTallosEmpaque || 0;
          valorVenta += empaque.valorTotalEmpaque || 0;
        });

        // Calcular IVA y total
        const tieneIVA = headerData.IVA === 1;
        const iva = tieneIVA ? valorVenta * 0.19 : 0;
        const totalVenta = valorVenta + iva;

        // 4. Actualizar TODOS los estados con los valores calculados
        setHeader(prev => ({
          ...prev,
          totalPiezas: totalPiezas.toString(),
          equivalenciaFulles: totalFulles.toString(),
          totalTallos: totalTallos.toString(),
          valorVenta: valorVenta.toString(),
          tieneIVA: tieneIVA,
          iva: iva.toString(),
          totalVenta: totalVenta.toString()
        }));

        setEmpaques(empaquesTransformados);

        // Si es duplicado, limpiar IDs para que se guarde como nuevo
        if (pedido.duplicar) {
          setHeader(prev => ({
            ...prev,
            noPedido: 'PED-000000',
            noInvoice: '0',
            noEtiqueta: '0',
            noPlanilla: '0',
            noFito: '0',
            anulado: false,
            estadoPedido: 'Pendiente',
          }));
          setDocumentos({
            factura: { numero: '', fecha: '', generado: false },
            planilla: { numero: '', fecha: '', generado: false },
            etiqueta: { numero: '', fecha: '', generado: false },
            fitosanitario: { numero: '', fecha: '', generado: false },
          });
          Swal.fire({
            icon: 'info',
            title: 'Pedido Duplicado',
            html: `
            <div class="text-left">
              <p>Se ha duplicado el pedido como <strong>nuevo</strong>.</p>
              <p>Modifique lo necesario y guárdelo.</p>
              <p class="mt-2"><strong>Empaques:</strong> ${empaquesTransformados.length}</p>
              <p><strong>Valor total:</strong> $${valorVenta.toLocaleString()}</p>
            </div>
          `,
          });
        } else {
          // 5. Mostrar mensaje de éxito con resumen
          Swal.fire({
            icon: 'success',
            title: 'Pedido Cargado',
            html: `
            <div class="text-left">
              <p><strong>Pedido:</strong> ${headerData.NumeroPedido || `PED-${headerData.IdEncabPedido}`}</p>
              <p><strong>Empaques:</strong> ${empaquesTransformados.length}</p>
              <p><strong>Piezas totales:</strong> ${totalPiezas}</p>
              <p><strong>Fulles totales:</strong> ${totalFulles.toFixed(3)}</p>
              <p><strong>Tallos totales:</strong> ${totalTallos}</p>
              <p><strong>Valor total:</strong> $${valorVenta.toLocaleString()}</p>
            </div>
          `,
            timer: 3000
          });
        }

      } else {
        throw new Error(res.message || "Error al cargar el pedido");
      }
    } catch (error) {
      console.error("Error cargando pedido:", error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'No se pudo cargar el pedido. Intenta nuevamente.',
      });
    } finally {
      setCargandoPedido(false);
    }
  };

  // --------------------------------------------------------------
  // Anular pedido (doble confirmación + motivo obligatorio)
  // --------------------------------------------------------------
  async function handleAnular() {
    if (header.noPedido === "PED-000000") {
      Swal.fire("Aviso", "No hay un pedido para anular", "info");
      return;
    }
    if (header.anulado) {
      Swal.fire("Aviso", "Este pedido ya está anulado", "info");
      return;
    }

    // 1ª confirmación
    const primera = await Swal.fire({
      title: "¿Está seguro?",
      html: `Va a anular el pedido <strong>${header.noPedido}</strong>.<br/>Esta acción es <strong>irreversible</strong> y afectará todos los procesos relacionados.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Sí, continuar",
      cancelButtonText: "Cancelar",
      reverseButtons: true,
    });
    if (!primera.isConfirmed) return;

    // 2ª confirmación con motivo obligatorio
    const segunda = await Swal.fire({
      title: "Confirmación final",
      html: '<input id="motivo-anulacion-pedido" class="swal2-input" placeholder="Motivo de la anulación (obligatorio)" maxlength="300" />',
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Anular definitivamente",
      cancelButtonText: "Cancelar",
      reverseButtons: true,
      preConfirm: () => {
        const motivo = document.getElementById("motivo-anulacion-pedido").value.trim();
        if (!motivo) {
          Swal.showValidationMessage("Debe indicar el motivo de la anulación");
          return false;
        }
        return motivo;
      },
    });
    if (!segunda.isConfirmed) return;

    const idPedido = parseInt(header.noPedido.replace("PED-", "")) || 0;
    if (!idPedido) {
      Swal.fire("Aviso", "No se pudo determinar el pedido a anular", "warning");
      return;
    }

    setAnulando(true);
    try {
      Swal.fire({
        title: "Anulando pedido...",
        text: "Por favor espere",
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading(),
      });

      const resultado = await anularPedido(idPedido, segunda.value);

      if (resultado.success) {
        Swal.fire({
          icon: "success",
          title: "¡Anulado!",
          text: resultado.message,
          timer: 2000,
          showConfirmButton: false,
        });
        setHeader(prev => ({ ...prev, anulado: true, estadoPedido: "Anulado" }));
      } else {
        throw new Error(resultado.message || "Error al anular el pedido");
      }
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo anular el pedido", "error");
    } finally {
      setAnulando(false);
    }
  }

  // --------------------------------------------------------------
  // Renderizado
  // --------------------------------------------------------------
  if (loadingDatos) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Cargando datos iniciales...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6 px-2 md:px-0">
      {/* ── Barra de acciones profesional ── */}
      <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl shadow-xl overflow-hidden">
        {/* Cabecera info */}
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700/60">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-xl flex items-center justify-center shadow-lg shadow-blue-900/40 flex-shrink-0">
              <CreditCard className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-white font-bold text-base lg:text-lg leading-tight">Pedidos de Exportación</h2>
              <p className="text-slate-400 text-xs">{CLIENTE.titulo} — Sistema de pedidos</p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              header.noPedido !== 'PED-000000'
                ? 'bg-green-500/15 text-green-400 border-green-500/25'
                : 'bg-amber-500/15 text-amber-400 border-amber-500/25'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${header.noPedido !== 'PED-000000' ? 'bg-green-400 animate-pulse' : 'bg-amber-400'}`} />
              {header.noPedido !== 'PED-000000' ? header.estadoPedido || 'Guardado' : 'Sin guardar'}
            </div>
            <span className="text-slate-500 text-xs font-mono hidden sm:block">{header.noPedido}</span>
          </div>
        </div>
        {/* Botones */}
        <div className="px-5 py-3">
          <div className={`${menuCompacto ? 'hidden sm:flex' : 'flex'} flex-wrap sm:flex-nowrap gap-2`}>
            <button
              onClick={() => setMostrarModalBuscar(true)}
              className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 border border-white/15 text-white rounded-xl px-4 py-2.5 transition-all duration-200 font-semibold text-sm flex-1 min-w-[85px]"
            >
              <Search className="w-4 h-4 flex-shrink-0" />
              <span>Buscar</span>
            </button>
            <button
              onClick={handleSave}
              disabled={guardando || header.anulado}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 transition-all duration-200 font-semibold text-sm flex-1 min-w-[85px] ${
                guardando || header.anulado
                  ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white shadow-md shadow-green-900/40'
              }`}
            >
              {guardando ? (
                <><div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-slate-400 flex-shrink-0" /><span>Guardando...</span></>
              ) : (
                <><Save className="w-4 h-4 flex-shrink-0" /><span>{header.noPedido !== "PED-000000" ? "Actualizar" : "Guardar"}</span></>
              )}
            </button>
            <button
              onClick={handleNew}
              className="flex items-center justify-center gap-2 bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-500 hover:to-slate-600 text-white rounded-xl px-4 py-2.5 transition-all duration-200 font-semibold text-sm flex-1 min-w-[85px]"
            >
              <Plus className="w-4 h-4 flex-shrink-0" />
              <span>Nuevo</span>
            </button>
            <button
              onClick={handleExportExcel}
              disabled={header.noPedido === "PED-000000"}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 transition-all duration-200 font-semibold text-sm flex-1 min-w-[85px] ${
                header.noPedido !== "PED-000000"
                  ? 'bg-gradient-to-r from-teal-600 to-emerald-700 hover:from-teal-500 hover:to-emerald-600 text-white shadow-md shadow-teal-900/40'
                  : 'bg-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Download className="w-4 h-4 flex-shrink-0" />
              <span>Excel</span>
            </button>
            <button
              onClick={handleAnular}
              disabled={header.noPedido === "PED-000000" || header.anulado || anulando}
              title={header.anulado ? "Este pedido ya está anulado" : "Anular el pedido"}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 transition-all duration-200 font-semibold text-sm flex-1 min-w-[85px] ${
                header.noPedido !== "PED-000000" && !header.anulado
                  ? 'bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white shadow-md shadow-red-900/40'
                  : 'bg-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              {anulando ? (
                <><div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-slate-400 flex-shrink-0" /><span>Anulando...</span></>
              ) : (
                <><XCircle className="w-4 h-4 flex-shrink-0" /><span>{header.anulado ? "Anulado" : "Anular"}</span></>
              )}
            </button>
          </div>
        </div>
      </div>

      {header.anulado && (
        <div className="flex items-center gap-2 bg-red-600/15 border border-red-500/40 text-red-300 rounded-xl px-4 py-3 text-sm font-semibold">
          ⛔ Este pedido está <strong>ANULADO</strong> y no puede modificarse. Solo lectura.
        </div>
      )}

      {/* Encabezado del pedido */}
      <fieldset disabled={header.anulado} className="min-w-0 border-0 p-0 m-0">
      <PedidoHeader
        header={header}
        onChange={handleHeaderChange}
        clientes={datosSelect.clientes}
        ejecutivos={datosSelect.ejecutivos}
        monedas={datosSelect.monedas}
        aerolineas={datosSelect.aerolineas}
        agencias={datosSelect.agencias}
        razonesSociales={datosSelect.razonesSociales}
        inputRefs={headerRefs}
      />
      </fieldset>

      {/* NOTA: el panel de Documentos queda FUERA del fieldset deshabilitado a
          propósito: con el pedido anulado los PDF sí se pueden generar y salen
          con la marca de agua "ANULADO". Los datos siguen en solo lectura. */}

      {/* =========================================================== */}
      {/* NUEVA SECCIÓN: DOCUMENTOS DEL PEDIDO - MOVIDA ARRIBA       */}
      {/* =========================================================== */}
      <div className="bg-white rounded-lg md:rounded-xl shadow-sm md:shadow-md p-3 md:p-4">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-base md:text-lg font-semibold text-slate-700">
            📄 Documentos del Pedido
          </h3>
          <div className="text-xs text-gray-500">
            {header.noPedido !== "PED-000000" ? "Disponibles" : "Guarde el pedido primero"}
          </div>
        </div>

        {/* BOTONES PARA GENERAR DOCUMENTOS - RESPONSIVOS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          {/* FACTURA */}
          <button
            onClick={() => header.noPedido !== "PED-000000" && setMostrarModalFactura(true)}
            disabled={header.noPedido === "PED-000000"}
            className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${header.noPedido !== "PED-000000"
              ? "bg-green-50 border-green-200 hover:bg-green-100 hover:shadow-sm"
              : "bg-gray-100 border-gray-200 cursor-not-allowed"
              }`}
          >
            <div className="text-2xl mb-1">🧾</div>
            <div className="font-medium text-sm text-gray-800">Factura</div>
            <div className="text-xs text-gray-600 mt-0.5">Generar PDF</div>
          </button>

          {/* PLANILLA */}
          <button
            onClick={() => header.noPedido !== "PED-000000" && setMostrarModalPlanilla(true)}
            disabled={header.noPedido === "PED-000000"}
            className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${header.noPedido !== "PED-000000"
              ? "bg-blue-50 border-blue-200 hover:bg-blue-100 hover:shadow-sm"
              : "bg-gray-100 border-gray-200 cursor-not-allowed"
              }`}
          >
            <div className="text-2xl mb-1">📋</div>
            <div className="font-medium text-sm text-gray-800">Planilla</div>
            <div className="text-xs text-gray-600 mt-0.5">Datos de transporte</div>
          </button>

          {/* ETIQUETA */}
          <button
            onClick={() => {
              // Usar header.totalPiezas en lugar de totalPiezas
              const piezas = parseInt(header.totalPiezas) || 0;
              if (header.noPedido !== "PED-000000" && piezas > 0) {
                setMostrarModalEtiqueta(true);
              } else if (piezas === 0) {
                Swal.fire({
                  icon: 'warning',
                  title: 'No hay piezas',
                  text: 'El pedido no tiene piezas para generar etiquetas',
                });
              }
            }}
            disabled={header.noPedido === "PED-000000" || (parseInt(header.totalPiezas) || 0) === 0}
            className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${header.noPedido !== "PED-000000" && (parseInt(header.totalPiezas) || 0) > 0
              ? "bg-purple-50 border-purple-200 hover:bg-purple-100 hover:shadow-sm"
              : "bg-gray-100 border-gray-200 cursor-not-allowed"
              }`}
          >
            <div className="text-2xl mb-1">🏷️</div>
            <div className="font-medium text-sm text-gray-800">Etiqueta</div>
            <div className="text-xs text-gray-600 mt-0.5">Marcación</div>
          </button>

          {/* FITOSANITARIO */}
          <button
            onClick={() => {
              const fitoNum = parseInt(header.noFito) || 0;
              if (header.noPedido !== "PED-000000") {
                setMostrarModalFitosanitario(true);
              }
            }}
            disabled={header.noPedido === "PED-000000"}
            className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${header.noPedido !== "PED-000000"
              ? "bg-amber-50 border-amber-200 hover:bg-amber-100 hover:shadow-sm"
              : "bg-gray-100 border-gray-200 cursor-not-allowed"
              }`}
          >
            <div className="text-2xl mb-1">🌿</div>
            <div className="font-medium text-sm text-gray-800">Fitosanitario</div>
            <div className="text-xs text-gray-600 mt-0.5">Certificado</div>
          </button>
        </div>

        {/* ESTADO DE DOCUMENTOS GENERADOS */}
        {header.noPedido !== "PED-000000" && (
          <div className="border rounded-lg p-3 bg-gray-50">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">📊 Estado de Documentos</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {/* Factura */}
              <div className={`flex items-center justify-between p-2 rounded ${documentos.factura.generado ? 'bg-green-50 border border-green-200' : 'bg-gray-100'}`}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${documentos.factura.generado ? 'bg-green-500' : 'bg-gray-400'}`}></div>
                  <span className="text-sm font-medium text-gray-700">Factura</span>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold">{documentos.factura.numero || "Pendiente"}</div>
                  {documentos.factura.fecha && (
                    <div className="text-xs text-gray-500">{documentos.factura.fecha}</div>
                  )}
                </div>
              </div>

              {/* Planilla */}
              <div className={`flex items-center justify-between p-2 rounded ${documentos.planilla.generado ? 'bg-blue-50 border border-blue-200' : 'bg-gray-100'}`}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${documentos.planilla.generado ? 'bg-blue-500' : 'bg-gray-400'}`}></div>
                  <span className="text-sm font-medium text-gray-700">Planilla</span>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold">{documentos.planilla.numero || "Pendiente"}</div>
                  {documentos.planilla.fecha && (
                    <div className="text-xs text-gray-500">{documentos.planilla.fecha}</div>
                  )}
                </div>
              </div>

              {/* Etiqueta */}
              <div className={`flex items-center justify-between p-2 rounded ${documentos.etiqueta.generado ? 'bg-purple-50 border border-purple-200' : 'bg-gray-100'}`}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${documentos.etiqueta.generado ? 'bg-purple-500' : 'bg-gray-400'}`}></div>
                  <span className="text-sm font-medium text-gray-700">Etiqueta</span>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold">{documentos.etiqueta.numero || "Pendiente"}</div>
                  {documentos.etiqueta.fecha && (
                    <div className="text-xs text-gray-500">{documentos.etiqueta.fecha}</div>
                  )}
                </div>
              </div>

              {/* Fitosanitario */}
              <div className={`flex items-center justify-between p-2 rounded ${documentos.fitosanitario.generado ? 'bg-amber-50 border border-amber-200' : 'bg-gray-100'}`}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${documentos.fitosanitario.generado ? 'bg-amber-500' : 'bg-gray-400'}`}></div>
                  <span className="text-sm font-medium text-gray-700">Fitosanitario</span>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold">{documentos.fitosanitario.numero || (header.noFito !== "0" ? `FITO-${header.noFito.padStart(6, "0")}` : "Pendiente")}</div>
                  {documentos.fitosanitario.fecha && (
                    <div className="text-xs text-gray-500">{documentos.fitosanitario.fecha}</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* FIN NUEVA SECCIÓN MOVIDA ARRIBA */}

      {/* NUEVO: Componente de empaques (AHORA DESPUÉS DE DOCUMENTOS) */}
      {/* Los empaques sí quedan en solo lectura cuando el pedido está anulado */}
      <fieldset disabled={header.anulado} className="min-w-0 border-0 p-0 m-0">
      <PedidoEmpaque
        empaques={empaques}
        onChangeEmpaques={handleEmpaquesChange}
        productos={datosSelect.productos}
        tiposEmpaque={datosSelect.tiposEmpaque}
        unidadesFacturacion={datosSelect.unidadesFacturacion}
        predios={datosSelect.predios}
        monedaNombre={header.monedaNombre}
      />
      </fieldset>

      {/* Información adicional - COMPACTA */}
      <div className="bg-white rounded-lg md:rounded-xl shadow-sm md:shadow-md p-3 md:p-4">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm md:text-base font-semibold text-slate-700">Ayuda Rápida</h4>
          <button
            onClick={() => {
              Swal.fire({
                icon: 'info',
                title: 'Tips Rápidos',
                html: `
                  <div class="text-left space-y-2">
                    <p><b>✓</b> Cada empaque puede contener múltiples productos</p>
                    <p><b>✓</b> Bouquets permiten crear recetas con ingredientes</p>
                    <p><b>✓</b> Totales se calculan automáticamente</p>
                    <p><b>✓</b> Toque los encabezados para expandir/colapsar</p>
                    <p><b>✓</b> Fulles se calculan según equivalencia del tipo de empaque</p>
                    <p><b>✓</b> IVA se calcula automáticamente al marcar la casilla</p>
                    <p><b>✓</b> <strong>Descripción es obligatoria</strong> para cada producto</p>
                    <p><b>✓</b> Descripción se autocompleta con Producto + Variedad + Grado</p>
                  </div>
                `,
                confirmButtonText: 'Entendido'
              });
            }}
            className="text-xs text-blue-600 hover:text-blue-800"
          >
            Ver más tips
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 text-xs md:text-sm">
          <div className="p-2 bg-blue-50 rounded-lg flex items-center gap-2">
            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
            <div className="text-gray-600">
              <span className="font-medium text-blue-700">IVA:</span> Marque la casilla para calcular automáticamente el 19%
            </div>
          </div>
          <div className="p-2 bg-purple-50 rounded-lg flex items-center gap-2">
            <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
            <div className="text-gray-600">
              <span className="font-medium text-purple-700">Fulles:</span> Se calculan según la equivalencia del tipo de empaque
            </div>
          </div>
          <div className="p-2 bg-green-50 rounded-lg flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            <div className="text-gray-600">
              <span className="font-medium text-green-700">Descripción:</span> Campo obligatorio para todos los productos
            </div>
          </div>
          <div className="p-2 bg-amber-50 rounded-lg flex items-center gap-2">
            <div className="w-2 h-2 bg-amber-500 rounded-full"></div>
            <div className="text-gray-600">
              <span className="font-medium text-amber-700">Autocompletado:</span> Descripción se genera automáticamente al seleccionar Producto + Variedad + Grado
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================== */}
      {/* MODALES PARA DOCUMENTOS - SOLO VISUAL POR AHORA            */}
      {/* =========================================================== */}

      {/* MODAL FACTURA - CON FUNCIONALIDAD REAL */}
      {mostrarModalFactura && (
        <ModalFactura
          isOpen={mostrarModalFactura}
          onClose={() => setMostrarModalFactura(false)}
          pedidoId={header.noPedido.replace("PED-", "")}
          pedidoNumero={header.noPedido}
          facturaExistente={header.noInvoice !== "0"}
          numeroFacturaExistente={header.noInvoice !== "0" ? `FACT-${header.noInvoice.padStart(6, "0")}` : ""}
          onFacturaGenerada={(facturaData) => {
            console.log("Factura generada recibida:", facturaData);

            // Actualizar estado local
            setDocumentos(prev => ({
              ...prev,
              factura: {
                numero: facturaData.numeroFactura,
                fecha: new Date().toLocaleDateString('es-CO'),
                generado: true
              }
            }));

            // Actualizar header con el número de factura
            setHeader(prev => ({
              ...prev,
              noInvoice: facturaData.numeroFactura.replace("FACT-", ""),
              estadoPedido: "Facturado" // También actualizar estado si es necesario
            }));

            // Cerrar modal
            setMostrarModalFactura(false);

            // Mostrar mensaje de éxito
            Swal.fire({
              icon: 'success',
              title: 'Factura asignada',
              text: `Factura ${facturaData.numeroFactura} asignada al pedido ${header.noPedido}`,
              timer: 3000
            });
          }}
        />
      )}

      {/* MODAL PLANILLA - NUEVA VERSIÓN */}
      {mostrarModalPlanilla && (
        <ModalPlanilla
          isOpen={mostrarModalPlanilla}
          onClose={() => setMostrarModalPlanilla(false)}
          pedidoId={header.noPedido.replace("PED-", "")}
          pedidoNumero={header.noPedido}
          facturaExistente={header.noInvoice !== "0"}
          numeroFacturaExistente={header.noInvoice !== "0" ? `FACT-${header.noInvoice.padStart(6, "0")}` : ""}
          planillaExistente={header.noPlanilla !== "0"}
          numeroPlanillaExistente={header.noPlanilla !== "0" ? `PLAN-${header.noPlanilla.padStart(4, "0")}` : ""}
          conductores={datosSelect.conductores}
          ayudantes={datosSelect.ayudantes}
          datosPedido={{
            awb: header.guiaMaster,
            awbHija: header.guiaHija,
            awbNieta: header.guiaNieta,
            aerolinea: datosSelect.aerolineas.find(a => a.id === header.aerolinea)?.nombre || "",
            agencia: datosSelect.agencias.find(a => a.id === header.agencia)?.nombre || "",
            cliente: datosSelect.clientes.find(c => c.id === header.cliente)?.nombre || "",
            totalPiezas: header.totalPiezas,
            equivalenciaFulles: header.equivalenciaFulles,
            totalTallos: header.totalTallos
          }}
          onPlanillaGenerada={(planillaData) => {
            console.log("Planilla generada recibida:", planillaData);

            // Actualizar estado local
            setDocumentos(prev => ({
              ...prev,
              planilla: {
                numero: planillaData.numeroPlanilla,
                fecha: new Date().toLocaleDateString('es-CO'),
                generado: true
              }
            }));

            // Actualizar header con el número de planilla
            setHeader(prev => ({
              ...prev,
              noPlanilla: planillaData.numeroPlanilla.replace("PLAN-", ""),
              estadoPedido: prev.estadoPedido === "Facturado" ? "Planillado" : prev.estadoPedido
            }));

            // Cerrar modal
            setMostrarModalPlanilla(false);

            // Mostrar mensaje de éxito
            Swal.fire({
              icon: 'success',
              title: planillaData.numeroPlanilla ? '¡Planilla actualizada!' : '¡Planilla generada!',
              text: `${planillaData.numeroPlanilla} ${planillaData.numeroPlanilla ? 'actualizada' : 'asignada'} al pedido ${header.noPedido}`,
              timer: 3000
            });
          }}
        />
      )}

      {/* MODAL ETIQUETAS - NUEVA VERSIÓN CON FUNCIONALIDAD REAL */}
      {mostrarModalEtiqueta && (
        <ModalEtiqueta
          isOpen={mostrarModalEtiqueta}
          onClose={() => setMostrarModalEtiqueta(false)}
          pedidoId={header.noPedido.replace("PED-", "")}
          pedidoNumero={header.noPedido}
          totalPiezas={parseInt(header.totalPiezas) || 0}
          datosPedido={{
            cliente: datosSelect.clientes.find(c => c.id === header.cliente)?.nombre || "",
            awb: header.guiaMaster,
            awbHija: header.guiaHija,
            poCliente: header.poCodeEncab,
            aerolinea: datosSelect.aerolineas.find(a => a.id === header.aerolinea)?.nombre || "",
            agencia: datosSelect.agencias.find(a => a.id === header.agencia)?.nombre || "",
          }}
        />
      )}

      {/* MODAL FITOSANITARIO - VERSIÓN COMPLETA */}
      {mostrarModalFitosanitario && (
        <ModalFitosanitario
          isOpen={mostrarModalFitosanitario}
          onClose={() => setMostrarModalFitosanitario(false)}
          pedidoId={header.noPedido.replace("PED-", "")}
          pedidoNumero={header.noPedido}
          fitoExistente={header.noFito !== "0"}
          numeroFitoExistente={header.noFito !== "0" ? `FITO-${header.noFito.padStart(6, "0")}` : ""}
          onFitosanitarioGenerada={(fitoData) => {
            console.log("Fitosanitario generado recibido:", fitoData);

            // Actualizar estado local
            setDocumentos(prev => ({
              ...prev,
              fitosanitario: {
                numero: fitoData.numeroFitosanitario,
                fecha: new Date().toLocaleDateString('es-CO'),
                generado: true
              }
            }));

            // Actualizar header con el número de fitosanitario
            setHeader(prev => ({
              ...prev,
              noFito: fitoData.numeroFitosanitarioInt.toString(),
              estadoPedido: "Fitosanitado"
            }));

            // Cerrar modal
            setMostrarModalFitosanitario(false);

            // Mostrar mensaje de éxito
            Swal.fire({
              icon: 'success',
              title: 'Fitosanitario asignado',
              html: `
          <div class="text-left">
            <p>Fitosanitario <strong>${fitoData.numeroFitosanitario}</strong></p>
            <p>asignado al pedido <strong>${header.noPedido}</strong></p>
            <p class="text-sm text-gray-600 mt-2">Vigencia: ${fitoData.fechaVigenciaInicial} al ${fitoData.fechaVigenciaFinal}</p>
          </div>
        `,
              timer: 3000
            });
          }}
        />
      )}

      {/* Modal de búsqueda de pedidos */}
      <ModalBuscarPedidos
        isOpen={mostrarModalBuscar}
        onClose={() => setMostrarModalBuscar(false)}
        onSeleccionarPedido={handleSeleccionarPedido}
      />

      {/* Loading overlay mientras carga el pedido */}
      {cargandoPedido && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-700">Cargando pedido...</p>
          </div>
        </div>
      )}
    </div>
  );
}