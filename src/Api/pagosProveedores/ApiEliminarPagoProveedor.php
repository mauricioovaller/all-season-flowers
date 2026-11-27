<?php
// src/Api/pagosProveedores/ApiEliminarPagoProveedor.php
header("Content-Type: application/json");

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    echo json_encode(["success" => false, "message" => "Método no permitido"]);
    exit;
}

require_once __DIR__ . '/../config/empresa.php';
require_once CONEXION_BD_PATH;

if ($enlace->connect_error) {
    echo json_encode(["success" => false, "message" => "Error de conexión"]);
    exit;
}

$json = file_get_contents("php://input");
$data = json_decode($json, true);

if (!$data || !isset($data['idPagoProveedor'])) {
    echo json_encode(["success" => false, "message" => "No se recibió ID de pago"]);
    exit;
}

$idPagoProveedor = intval($data['idPagoProveedor']);

// Iniciar transacción
$enlace->begin_transaction();

try {
    // 1. Verificar que el pago existe y no está anulado
    $sqlCheck = "SELECT Anulado FROM SAS_EncabPagoProveedor WHERE IdEncabPagoProveedor = ?";
    $stmtCheck = $enlace->prepare($sqlCheck);
    if (!$stmtCheck) {
        throw new Exception("Error preparando consulta de verificación: " . $enlace->error);
    }
    $stmtCheck->bind_param("i", $idPagoProveedor);
    $stmtCheck->execute();
    $stmtCheck->bind_result($anulado);
    $found = $stmtCheck->fetch();
    $stmtCheck->close();

    if (!$found) {
        throw new Exception("Pago no encontrado");
    }

    if ($anulado == 1) {
        throw new Exception("El pago ya está anulado");
    }

    // 2. Marcar como anulado (no eliminar físicamente para mantener historial)
    $sqlUpdate = "UPDATE SAS_EncabPagoProveedor SET Anulado = 1 WHERE IdEncabPagoProveedor = ?";
    $stmtUpdate = $enlace->prepare($sqlUpdate);
    if (!$stmtUpdate) {
        throw new Exception("Error preparando actualización: " . $enlace->error);
    }
    $stmtUpdate->bind_param("i", $idPagoProveedor);
    $stmtUpdate->execute();

    if ($stmtUpdate->affected_rows === 0) {
        throw new Exception("No se pudo anular el pago");
    }

    $stmtUpdate->close();

    // 3. Recalcular el campo Pago de los movimientos legacy incluidos en este
    //    pago: al quedar el encabezado anulado dejan de contar como pagados.
    //    (El detalle no se toca: se conserva el histórico de lo que se pagó y
    //    todas las consultas de saldo validan epp.Anulado = 0.)
    $sqlRecalcLegacy = "
        UPDATE SAS_LegacyMovimientos leg
        SET leg.Pago = COALESCE((
            SELECT SUM(dpp.ValorPago)
            FROM SAS_DetPagoProveedor dpp
            INNER JOIN SAS_EncabPagoProveedor epp
                    ON epp.IdEncabPagoProveedor = dpp.IdEncabPagoProveedor
            WHERE dpp.IdEncabCompra = (-leg.IdLegacyMovimiento)
              AND dpp.Anulado = 0
              AND epp.Anulado = 0
        ), 0)
        WHERE leg.Tipo = 'P'
          AND leg.IdLegacyMovimiento IN (
              SELECT ABS(d.IdEncabCompra)
              FROM SAS_DetPagoProveedor d
              WHERE d.IdEncabPagoProveedor = ?
          )";
    $stmtRecalcLegacy = $enlace->prepare($sqlRecalcLegacy);
    if (!$stmtRecalcLegacy) {
        throw new Exception("Error preparando recálculo de movimientos legacy: " . $enlace->error);
    }
    $stmtRecalcLegacy->bind_param("i", $idPagoProveedor);
    $stmtRecalcLegacy->execute();
    if ($stmtRecalcLegacy->errno) {
        throw new Exception("Error recalculando movimientos legacy: " . $stmtRecalcLegacy->error);
    }
    $stmtRecalcLegacy->close();

    $enlace->commit();

    echo json_encode([
        "success" => true,
        "message" => "Pago anulado correctamente",
        "numeroPago" => "PAG-PROV-" . str_pad($idPagoProveedor, 6, "0", STR_PAD_LEFT)
    ]);
} catch (Exception $e) {
    $enlace->rollback();
    error_log("Error en ApiEliminarPagoProveedor.php: " . $e->getMessage());
    echo json_encode(["success" => false, "message" => $e->getMessage()]);
} finally {
    if (isset($enlace)) $enlace->close();
}
