-- Agregar campo para configuración de Mercado Pago en la tabla configuracion
-- Ejecutar este script para actualizar la base de datos

-- Verificar si la columna ya existe antes de agregarla
SET @column_exists = (
    SELECT COUNT(*) 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'taller_grafica' 
    AND TABLE_NAME = 'configuracion' 
    AND COLUMN_NAME = 'mp_access_token'
);

-- Agregar columna solo si no existe (compatible con MySQL estándar)
SET @sql = IF(@column_exists = 0, 
    'ALTER TABLE configuracion ADD COLUMN mp_access_token VARCHAR(255) DEFAULT NULL COMMENT "Access Token de Mercado Pago para sincronización de pagos"',
    'SELECT "La columna mp_access_token ya existe" AS mensaje'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Verificar que se agregó correctamente
SELECT 
    CASE 
        WHEN COUNT(*) > 0 THEN CONCAT('✓ Columna mp_access_token agregada/existente correctamente')
        ELSE '✗ Error: La columna no existe'
    END AS resultado
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_SCHEMA = 'taller_grafica'
AND TABLE_NAME = 'configuracion' 
AND COLUMN_NAME = 'mp_access_token';
