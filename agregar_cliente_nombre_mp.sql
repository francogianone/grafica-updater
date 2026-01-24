-- Agregar columna cliente_nombre a la tabla transferencias_mp
ALTER TABLE transferencias_mp 
ADD COLUMN cliente_nombre VARCHAR(255) DEFAULT NULL AFTER cliente_email;

-- Actualizar registros existentes para extraer nombre del email si es posible
UPDATE transferencias_mp 
SET cliente_nombre = SUBSTRING_INDEX(cliente_email, '@', 1) 
WHERE cliente_nombre IS NULL AND cliente_email IS NOT NULL;
