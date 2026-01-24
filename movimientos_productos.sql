-- Tabla para relacionar movimientos de caja con productos vinculados
CREATE TABLE IF NOT EXISTS `movimientos_caja_productos` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `movimiento_id` INT NOT NULL,
  `producto_id` INT NOT NULL,
  `cantidad` INT NOT NULL DEFAULT 1,
  `nombre_producto` VARCHAR(200) NOT NULL,
  `fecha` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`movimiento_id`) REFERENCES `movimientos_caja`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Índices para mejor rendimiento
CREATE INDEX idx_movimiento ON movimientos_caja_productos(movimiento_id);
CREATE INDEX idx_producto ON movimientos_caja_productos(producto_id);
