-- Tabla para almacenar transferencias de Mercado Pago
CREATE TABLE IF NOT EXISTS `transferencias_mp` (
  `id` int NOT NULL AUTO_INCREMENT,
  `id_mp` varchar(100) NOT NULL UNIQUE,
  `fecha` datetime NOT NULL,
  `monto_bruto` decimal(10,2) NOT NULL,
  `comision` decimal(10,2) DEFAULT 0.00,
  `monto_neto` decimal(10,2) NOT NULL,
  `concepto` varchar(255) DEFAULT NULL,
  `cliente_email` varchar(255) DEFAULT NULL,
  `estado` varchar(50) DEFAULT 'approved',
  `metodo` varchar(50) DEFAULT NULL,
  `registrado_en_caja` tinyint(1) DEFAULT 0,
  `caja_id` int DEFAULT NULL,
  `usuario` varchar(100) DEFAULT NULL,
  `fecha_registro` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_fecha` (`fecha`),
  KEY `idx_estado` (`estado`),
  KEY `idx_registrado` (`registrado_en_caja`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
