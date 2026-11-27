-- ============================================================================
-- Devoluciones Compras — Flete, Fumigación y Otros
-- ----------------------------------------------------------------------------
-- Los tres conceptos se guardan por línea de compra (SAS_DetProductoCompra) y
-- suman al valor de la devolución y al estado de cuenta del proveedor.
--
-- ESTADO (14/11/2026): las columnas YA EXISTEN en las dos bases:
--   • datenban_AllSeasonFlowers
--   • datenban_FlagracolSAS
-- Por eso este script NO requiere ejecución: solo verifica.
--
-- Si en el futuro se crea una base desde un respaldo antiguo, ejecutar el
-- bloque ALTER de abajo UNA VEZ sobre esa base.
-- ============================================================================

-- 1) Verificación: deben aparecer 3 filas por cada base.
SELECT
    TABLE_SCHEMA,
    TABLE_NAME,
    COLUMN_NAME,
    COLUMN_TYPE,
    IS_NULLABLE,
    COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_NAME = 'SAS_DetProductoCompra'
  AND COLUMN_NAME IN ('Flete', 'Fumigacion', 'Otros')
ORDER BY TABLE_SCHEMA, COLUMN_NAME;

-- 2) Solo si falta alguna columna (base antigua). Ejecutar en la base activa:
--
-- ALTER TABLE SAS_DetProductoCompra
--     ADD COLUMN Flete      DOUBLE NOT NULL DEFAULT 0,
--     ADD COLUMN Fumigacion DOUBLE NOT NULL DEFAULT 0,
--     ADD COLUMN Otros      DOUBLE NOT NULL DEFAULT 0;
--
-- 3) Comprobación rápida de que las devoluciones de compras ya guardadas
--    (si existieran) suman los conceptos:
--
-- SELECT ec.IdEncabCompra,
--        SUM(dpc.TallosDevolucion * dpc.Precio_Compra
--            + COALESCE(dpc.Flete, 0)
--            + COALESCE(dpc.Fumigacion, 0)
--            + COALESCE(dpc.Otros, 0)) AS valorDevolucion
-- FROM SAS_EncabCompra ec
-- INNER JOIN SAS_DetProductoCompra dpc ON dpc.IdEncabCompra = ec.IdEncabCompra
-- WHERE ec.IdDevolucion > 0
--   AND ec.Anulado = 0
--   AND (dpc.TallosDevolucion > 0 OR dpc.Flete > 0 OR dpc.Fumigacion > 0 OR dpc.Otros > 0)
-- GROUP BY ec.IdEncabCompra;
