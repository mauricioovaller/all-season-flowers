<?php
//src/Api/pedidos/ApiGetPedidos.php
header("Content-Type: application/json");

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    echo json_encode(["success" => false, "message" => "Método no permitido"]);
    exit;
}

// Incluir conexión a la base de datos
require_once __DIR__ . '/../config/empresa.php';
require_once CONEXION_BD_PATH;

if ($enlace->connect_error) {
    echo json_encode(["success" => false, "message" => "Error de conexión: " . $enlace->connect_error]);
    exit;
}

// Leer parámetros de filtro
$json = file_get_contents("php://input");
$data = json_decode($json, true);

if (!$data) {
    echo json_encode(["success" => false, "message" => "No se recibieron datos JSON válidos"]);
    exit;
}

$filtroNumero = $data["filtroNumero"] ?? "";
$filtroCliente = $data["filtroCliente"] ?? "";
$filtroFecha = $data["filtroFecha"] ?? "";
$filtroEstado = $data["filtroEstado"] ?? "";
$filtroAgencia = $data["filtroAgencia"] ?? "";
$filtroFactura = $data["filtroFactura"] ?? "";

try {
    // Construir consulta base
    $sql = "SELECT 
                ep.IdEncabPedido AS idPedido,
                ep.IdEncabPedido AS NumeroPedido,
                ep.FechaSolicitud,
                ep.FechaEntrega,
                c.NOMBRE AS nombreCliente,
                e.NOMEJECUTIVO AS nombreEjecutivo,
                ep.Estado,
                ep.PO_Cliente,
                ep.Anulado,
                ep.Factura AS numeroFactura,
                age.NOMAGENCIA AS nombreAgencia
            FROM SAS_EncabPedido ep
            INNER JOIN GEN_Clientes c ON ep.IdCliente = c.IdCliente
            LEFT JOIN GEN_Ejecutivos e ON ep.IdEjecutivo = e.IdEjecutivo
            LEFT JOIN GEN_Agencias age ON ep.IdAgencia = age.IdAgencia
            WHERE 1=1";

    // Aplicar filtros
    $params = [];
    $types = "";

    if (!empty($filtroNumero)) {
        if (is_numeric($filtroNumero)) {
            $sql .= " AND ep.IdEncabPedido = ?";
            $params[] = $filtroNumero;
            $types .= "i";
        } else {
            $sql .= " AND ep.Factura LIKE ?";
            $params[] = "%" . $filtroNumero . "%";
            $types .= "s";
        }
    }

    if (!empty($filtroCliente)) {
        $sql .= " AND c.NOMBRE LIKE ?";
        $params[] = "%" . $filtroCliente . "%";
        $types .= "s";
    }

    if (!empty($filtroFecha)) {
        $sql .= " AND DATE(ep.FechaEntrega) = ?";
        $params[] = $filtroFecha;
        $types .= "s";
    }

    if (!empty($filtroEstado) && $filtroEstado !== "todos") {
        $sql .= " AND ep.Estado = ?";
        $params[] = $filtroEstado;
        $types .= "s";
    }

    if (!empty($filtroAgencia)) {
        $sql .= " AND age.NOMAGENCIA LIKE ?";
        $params[] = "%" . $filtroAgencia . "%";
        $types .= "s";
    }

    if (!empty($filtroFactura)) {
        // Acepta "FACT-000123" o "123": se extraen los dígitos y se busca
        // coincidencia parcial sobre el número con relleno a 6 (000123).
        $soloDigitos = preg_replace('/\D+/', '', (string)$filtroFactura);
        if ($soloDigitos !== '') {
            $sql .= " AND ep.Factura IS NOT NULL AND LPAD(ep.Factura, 6, '0') LIKE ?";
            $params[] = "%" . $soloDigitos . "%";
            $types .= "s";
        }
    }

    $sql .= " ORDER BY ep.IdEncabPedido DESC LIMIT 100";

    // Preparar y ejecutar
    $stmt = $enlace->prepare($sql);

    if (!$stmt) {
        throw new Exception("Error preparando consulta: " . $enlace->error);
    }

    if (!empty($params)) {
        $stmt->bind_param($types, ...$params);
    }

    $stmt->execute();

    // Vincular resultados
    $stmt->bind_result(
        $idPedido,
        $numeroPedido,
        $fechaSolicitud,
        $fechaEntrega,
        $nombreCliente,
        $nombreEjecutivo,
        $estado,
        $po_cliente,
        $anulado,
        $numeroFactura,
        $nombreAgencia
    );

    $pedidos = [];

    // Obtener resultados
    while ($stmt->fetch()) {
        $pedidos[] = [
            "idPedido" => $idPedido,
            "numeroPedido" => $numeroPedido ?? "PED-" . str_pad($idPedido, 6, "0", STR_PAD_LEFT),
            "fechaSolicitud" => $fechaSolicitud,
            "fechaEntrega" => $fechaEntrega,
            "cliente" => $nombreCliente,
            "ejecutivo" => $nombreEjecutivo,
            "estado" => $estado ?? "Pendiente",
            "purchaseOrder" => $po_cliente,
            "anulado" => $anulado,
            "factura" => $numeroFactura,
            "agencia" => $nombreAgencia,
            "valorTotal" => 0  // Valor por defecto
        ];
    }

    $stmt->close();
    $enlace->close();

    echo json_encode([
        "success" => true,
        "pedidos" => $pedidos,
        "total" => count($pedidos)
    ]);
} catch (Exception $e) {
    error_log("Error en buscarPedidos.php: " . $e->getMessage());

    if (isset($enlace)) {
        $enlace->close();
    }

    echo json_encode([
        "success" => false,
        "message" => "Error interno del servidor"
    ]);
}
