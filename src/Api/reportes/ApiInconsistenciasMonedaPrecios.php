<?php
// src/Api/reportes/ApiInconsistenciasMonedaPrecios.php
// ─────────────────────────────────────────────────────────────────────────────
// Reporte de documentos (PEDIDOS y COMPRAS) cuyos precios del detalle no
// concuerdan con la moneda del encabezado, o que mezclan dos escalas de precio.
//
// Devuelve, por documento: número, fecha, cliente/proveedor, moneda y los
// conteos por escala (nBajos / nAltos) más las líneas "ofensivas" para que el
// usuario sepa exactamente qué corregir. La decisión final de "hay
// inconsistencia" la toma el frontend con `utils/monedaPrecios.js`, para que el
// reporte y el aviso de los formularios digan siempre lo mismo.
//
// Multicliente: solo usa tablas compartidas (SAS_*, GEN_*). La moneda se
// clasifica por NOMBRE (peso/colombian/cop vs usd/eur/euro), no por IdMoneda,
// porque cada base numera las monedas a su manera.
// ─────────────────────────────────────────────────────────────────────────────
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");

require_once __DIR__ . '/../config/empresa.php';
require_once CONEXION_BD_PATH;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Método no permitido"], JSON_UNESCAPED_UNICODE);
    exit;
}

$json = file_get_contents('php://input');
$data = json_decode($json, true);

if (!$data || !isset($data['fechaInicio']) || !isset($data['fechaFin'])) {
    http_response_code(400);
    echo json_encode(
        ["success" => false, "message" => "Datos incompletos. Se requiere fechaInicio y fechaFin"],
        JSON_UNESCAPED_UNICODE
    );
    exit;
}

$fechaInicio = $data['fechaInicio'];
$fechaFin    = $data['fechaFin'];
$tipoFiltro  = $data['tipo'] ?? 'ambos'; // pedidos | compras | ambos
$incluirPedidos = $tipoFiltro !== 'compras';
$incluirCompras = $tipoFiltro !== 'pedidos';

// Umbrales: los define el frontend (mismas constantes que el aviso), con
// valores por defecto seguros. Se insertan como literales numéricos validados.
$umbralBajo = isset($data['umbralBajo']) ? floatval($data['umbralBajo']) : 10;
$umbralAlto = isset($data['umbralAlto']) ? floatval($data['umbralAlto']) : 50;
if ($umbralBajo <= 0) $umbralBajo = 10;
if ($umbralAlto <= $umbralBajo) $umbralAlto = 50;
$bajoSql = number_format($umbralBajo, 4, '.', '');
$altoSql = number_format($umbralAlto, 4, '.', '');

// Clasificación de la moneda por nombre (misma idea que clasificarMoneda() en JS).
// Se usan patrones sin tildes para no depender de la collation.
$caseTipoMoneda = fn(string $col) => "
    CASE
        WHEN LOWER(COALESCE($col,'')) LIKE '%peso%'
          OR LOWER(COALESCE($col,'')) LIKE '%colombian%'
          OR LOWER(COALESCE($col,'')) LIKE '%cop%' THEN 'PESO'
        WHEN LOWER(COALESCE($col,'')) LIKE '%usd%'
          OR LOWER(COALESCE($col,'')) LIKE '%eur%'
          OR LOWER(COALESCE($col,'')) LIKE '%euro%' THEN 'FUERTE'
        ELSE 'DESCONOCIDA'
    END";

// ── Base: una fila por línea de detalle (pedidos + compras) ──────────────────
$partes = [];

if ($incluirPedidos) {
    $partes[] = "
        SELECT
            'Pedido'                              AS tipo,
            e.IdEncabPedido                       AS id,
            e.Factura                             AS numero,
            e.FechaEntrega                        AS fecha,
            COALESCE(c.NOMBRE, '')                AS tercero,
            e.IdMoneda                            AS idMoneda,
            COALESCE(mo.Moneda, '')               AS moneda,
            dp.Descripcion                        AS descripcion,
            dp.Precio_Venta                       AS precio,
            " . $caseTipoMoneda('mo.Moneda') . "   AS tipoMoneda
        FROM SAS_DetProducto dp
        INNER JOIN SAS_EncabPedido e ON e.IdEncabPedido = dp.IdEncabPedido
        LEFT JOIN GEN_Clientes c ON c.IdCliente = e.IdCliente
        LEFT JOIN GEN_Monedas mo ON mo.IdMoneda = e.IdMoneda
        WHERE dp.Anulado = 0
          AND e.Anulado  = 0
          AND e.Factura  > 0
          AND dp.Precio_Venta > 0
          AND e.FechaEntrega BETWEEN ? AND ?
    ";
}

if ($incluirCompras) {
    $partes[] = "
        SELECT
            'Compra'                                 AS tipo,
            co.IdEncabCompra                         AS id,
            co.IdEncabCompra                         AS numero,
            co.FechaEntrega                          AS fecha,
            COALESCE(p.Proveedor, '')                AS tercero,
            co.IdMoneda                              AS idMoneda,
            COALESCE(mo2.Moneda, '')                 AS moneda,
            dc.Descripcion                           AS descripcion,
            dc.Precio_Compra                         AS precio,
            " . $caseTipoMoneda('mo2.Moneda') . "     AS tipoMoneda
        FROM SAS_DetProductoCompra dc
        INNER JOIN SAS_EncabCompra co ON co.IdEncabCompra = dc.IdEncabCompra
        LEFT JOIN GEN_Proveedores p ON p.IdProveedor = co.IdProveedor
        LEFT JOIN GEN_Monedas mo2 ON mo2.IdMoneda = co.IdMoneda
        WHERE dc.Anulado = 0
          AND co.Anulado  = 0
          AND dc.Precio_Compra > 0
          AND co.FechaEntrega BETWEEN ? AND ?
    ";
}

if (empty($partes)) {
    echo json_encode([
        "success" => true,
        "umbrales" => ["bajo" => $umbralBajo, "alto" => $umbralAlto],
        "documentos" => [],
        "totales" => ["documentos" => 0, "pedidos" => 0, "compras" => 0, "lineas" => 0],
        "truncado" => false,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$union = implode(" UNION ALL ", $partes);

$paramsFecha = [];
$tiposFecha  = "";
foreach ($partes as $ignorado) {
    $paramsFecha[] = $fechaInicio;
    $paramsFecha[] = $fechaFin;
    $tiposFecha   .= "ss";
}

// ── Query 1: documentos con conteos por escala ───────────────────────────────
$sqlDocs = "
    SELECT
        tipo, id, numero, fecha, tercero, idMoneda, moneda, tipoMoneda,
        COUNT(*) AS totalLineas,
        SUM(CASE WHEN precio < $bajoSql THEN 1 ELSE 0 END) AS nBajos,
        SUM(CASE WHEN precio >= $altoSql THEN 1 ELSE 0 END) AS nAltos
    FROM ($union) l
    GROUP BY tipo, id, numero, fecha, tercero, idMoneda, moneda, tipoMoneda
    HAVING (tipoMoneda = 'PESO'   AND nBajos > 0)
        OR (tipoMoneda = 'FUERTE' AND nAltos > 0)
        OR (tipoMoneda = 'DESCONOCIDA' AND nBajos > 0 AND nAltos > 0)
    ORDER BY fecha DESC, tipo, numero
    LIMIT 300
";

// ── Query 2: líneas que contradicen la moneda del documento ──────────────────
$sqlLineas = "
    SELECT tipo, id, descripcion, precio
    FROM ($union) l
    WHERE (tipoMoneda = 'PESO'   AND precio < $bajoSql)
       OR (tipoMoneda = 'FUERTE' AND precio >= $altoSql)
       OR (tipoMoneda = 'DESCONOCIDA' AND (precio < $bajoSql OR precio >= $altoSql))
    ORDER BY tipo, id, precio
";

try {
    // 1) Documentos
    $stmt = $enlace->prepare($sqlDocs);
    if (!$stmt) {
        throw new Exception("Error preparando consulta de documentos: " . $enlace->error);
    }
    $stmt->bind_param($tiposFecha, ...$paramsFecha);
    $stmt->execute();
    $stmt->bind_result(
        $tipo,
        $id,
        $numero,
        $fecha,
        $tercero,
        $idMoneda,
        $moneda,
        $tipoMoneda,
        $totalLineas,
        $nBajos,
        $nAltos
    );

    $documentos = [];
    while ($stmt->fetch()) {
        $clave = $tipo . '-' . $id;
        $documentos[$clave] = [
            "tipo"        => $tipo,
            "id"          => intval($id),
            "numero"      => intval($numero),
            "numeroTexto" => $tipo === 'Pedido'
                ? "FAC-" . str_pad((string) intval($numero), 6, "0", STR_PAD_LEFT)
                : "COMP-" . str_pad((string) intval($numero), 6, "0", STR_PAD_LEFT),
            "fecha"       => $fecha ? substr($fecha, 0, 10) : "",
            "tercero"     => $tercero,
            "idMoneda"    => intval($idMoneda),
            "moneda"      => $moneda,
            "tipoMoneda"  => $tipoMoneda,
            "totalLineas" => intval($totalLineas),
            "nBajos"      => intval($nBajos),
            "nAltos"      => intval($nAltos),
            "lineas"      => [],
        ];
    }
    $stmt->close();

    // 2) Líneas ofensivas (solo de los documentos devueltos)
    if (!empty($documentos)) {
        $stmtL = $enlace->prepare($sqlLineas);
        if (!$stmtL) {
            throw new Exception("Error preparando consulta de líneas: " . $enlace->error);
        }
        $stmtL->bind_param($tiposFecha, ...$paramsFecha);
        $stmtL->execute();
        $stmtL->bind_result($tipoL, $idL, $descripcionL, $precioL);

        while ($stmtL->fetch()) {
            $clave = $tipoL . '-' . $idL;
            if (isset($documentos[$clave]) && count($documentos[$clave]['lineas']) < 30) {
                $documentos[$clave]['lineas'][] = [
                    "descripcion" => $descripcionL,
                    "precio"      => floatval($precioL),
                ];
            }
        }
        $stmtL->close();
    }

    $lista = array_values($documentos);

    $totPedidos = 0;
    $totCompras = 0;
    $totLineas  = 0;
    foreach ($lista as $doc) {
        if ($doc['tipo'] === 'Pedido') {
            $totPedidos++;
        } else {
            $totCompras++;
        }
        $totLineas += $doc['nBajos'] + $doc['nAltos'];
    }

    echo json_encode([
        "success"   => true,
        "umbrales"  => ["bajo" => $umbralBajo, "alto" => $umbralAlto],
        "documentos" => $lista,
        "totales"   => [
            "documentos" => count($lista),
            "pedidos"    => $totPedidos,
            "compras"    => $totCompras,
            "lineas"     => $totLineas,
        ],
        "truncado"  => count($lista) >= 300,
    ], JSON_UNESCAPED_UNICODE);
} catch (Exception $e) {
    error_log("Error en ApiInconsistenciasMonedaPrecios.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "message" => "Error interno: " . $e->getMessage(),
        "documentos" => [],
        "totales" => ["documentos" => 0, "pedidos" => 0, "compras" => 0, "lineas" => 0],
    ], JSON_UNESCAPED_UNICODE);
} finally {
    if (isset($enlace)) {
        $enlace->close();
    }
}
