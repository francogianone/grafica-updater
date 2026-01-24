-- MySQL dump 10.13  Distrib 8.0.44, for Win64 (x86_64)
--
-- Host: localhost    Database: taller_grafica
-- ------------------------------------------------------
-- Server version	8.0.44

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `cajas`
--

DROP TABLE IF EXISTS `cajas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cajas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(50) NOT NULL,
  `saldo` decimal(10,2) DEFAULT '0.00',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cajas`
--

LOCK TABLES `cajas` WRITE;
/*!40000 ALTER TABLE `cajas` DISABLE KEYS */;
INSERT INTO `cajas` VALUES (1,'Libreria',42000.00),(2,'Grafica',5.00);
/*!40000 ALTER TABLE `cajas` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `categorias`
--

DROP TABLE IF EXISTS `categorias`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categorias` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categorias`
--

LOCK TABLES `categorias` WRITE;
/*!40000 ALTER TABLE `categorias` DISABLE KEYS */;
INSERT INTO `categorias` VALUES (1,'Gráfica'),(4,'Insumos'),(2,'Librería'),(6,'sa'),(3,'Servicios');
/*!40000 ALTER TABLE `categorias` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `clientes`
--

DROP TABLE IF EXISTS `clientes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `clientes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `apellido` varchar(100) DEFAULT NULL,
  `celular` varchar(50) NOT NULL,
  `email` varchar(100) DEFAULT NULL,
  `direccion` varchar(200) DEFAULT NULL,
  `fecha_registro` datetime DEFAULT CURRENT_TIMESTAMP,
  `cuit` varchar(20) DEFAULT NULL,
  `condicion_iva` varchar(50) DEFAULT 'Consumidor Final',
  `tipo_doc` varchar(20) DEFAULT 'DNI',
  `localidad` varchar(100) DEFAULT '',
  `provincia` varchar(100) DEFAULT '',
  `cp` varchar(20) DEFAULT '',
  `usuario` varchar(50) DEFAULT 'Sistema',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `clientes`
--

LOCK TABLES `clientes` WRITE;
/*!40000 ALTER TABLE `clientes` DISABLE KEYS */;
INSERT INTO `clientes` VALUES (5,'fadel','','','','','2025-12-09 22:29:24','20111111112','1','CUIT','','','','Sistema'),(6,'juan pepe','','','','','2025-12-09 22:36:33','444949494','5','DNI','','','','Sistema'),(7,'yyt','','','','','2025-12-10 16:08:54','','5','DNI','','','','Sistema'),(8,'llll','','','','','2025-12-10 17:11:07','','5','DNI','','','','Sistema'),(10,'tt','','','','','2025-12-10 17:29:40','','5','DNI','','','','Franco'),(11,'FADEL S.A.','','3442555555','prueba@gmail.com','Colon - Entre Rios','2025-12-21 12:05:12','30708142677','1','CUIT','','','','Franco');
/*!40000 ALTER TABLE `clientes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `configuracion`
--

DROP TABLE IF EXISTS `configuracion`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `configuracion` (
  `id` int NOT NULL DEFAULT '1',
  `nombre_empresa` varchar(100) DEFAULT 'Mi Gráfica',
  `direccion` varchar(200) DEFAULT 'Dirección Comercial',
  `telefono` varchar(50) DEFAULT 'Teléfono',
  `email_sistema` varchar(100) DEFAULT '',
  `password_sistema` varchar(100) DEFAULT '',
  `cuit_empresa` varchar(20) DEFAULT '',
  `costo_urgencia_trabajo` decimal(10,2) DEFAULT '0.00',
  `costo_urgencia_sello` decimal(10,2) DEFAULT '0.00',
  `dias_alerta_precaucion` int DEFAULT '3',
  `dias_alerta_urgente` int DEFAULT '5',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `configuracion`
--

LOCK TABLES `configuracion` WRITE;
/*!40000 ALTER TABLE `configuracion` DISABLE KEYS */;
INSERT INTO `configuracion` VALUES (1,'GRAFICA DIGITAL','San Martin 777 - Concepción del Uruguay - Entre Ríos','+54 9 3442 573972','frangianone@gmail.com','amuz zxfl mush erpr','20111111112',15000.00,8000.00,3,5);
/*!40000 ALTER TABLE `configuracion` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `detalle_facturas`
--

DROP TABLE IF EXISTS `detalle_facturas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `detalle_facturas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `factura_id` int NOT NULL,
  `producto_id` int DEFAULT NULL,
  `descripcion` varchar(200) NOT NULL,
  `cantidad` int DEFAULT '1',
  `precio_unitario` decimal(10,2) DEFAULT NULL,
  `subtotal` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `factura_id` (`factura_id`),
  CONSTRAINT `detalle_facturas_ibfk_1` FOREIGN KEY (`factura_id`) REFERENCES `facturas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `detalle_facturas`
--

LOCK TABLES `detalle_facturas` WRITE;
/*!40000 ALTER TABLE `detalle_facturas` DISABLE KEYS */;
INSERT INTO `detalle_facturas` VALUES (1,1,3,'Diseño Gráfico (Hora)',1,8400.00,8400.00),(2,2,3,'Diseño Gráfico (Hora)',1,8400.00,8400.00),(3,3,3,'Diseño Gráfico (Hora)',1,8400.00,8400.00);
/*!40000 ALTER TABLE `detalle_facturas` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `facturas`
--

DROP TABLE IF EXISTS `facturas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `facturas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `orden_id` int DEFAULT NULL,
  `tipo_comprobante` int DEFAULT NULL,
  `punto_venta` int DEFAULT NULL,
  `nro_comprobante` int DEFAULT NULL,
  `cae` varchar(50) DEFAULT NULL,
  `vto_cae` date DEFAULT NULL,
  `importe_total` decimal(10,2) DEFAULT NULL,
  `fecha_emision` datetime DEFAULT CURRENT_TIMESTAMP,
  `es_presupuesto` tinyint(1) DEFAULT '0',
  `metodo_pago` varchar(50) DEFAULT 'Efectivo',
  `condicion_venta` varchar(20) DEFAULT 'Contado',
  `ruta_pdf` varchar(255) DEFAULT NULL,
  `cliente_id` int DEFAULT NULL,
  `cuit_cliente` varchar(20) DEFAULT NULL,
  `tipo_doc_cliente` varchar(10) DEFAULT NULL,
  `saldo` decimal(10,2) DEFAULT '0.00',
  `caja_id` int DEFAULT NULL,
  `usuario` varchar(50) DEFAULT 'Sistema',
  PRIMARY KEY (`id`),
  KEY `orden_id` (`orden_id`),
  KEY `fk_factura_cliente` (`cliente_id`),
  CONSTRAINT `facturas_ibfk_1` FOREIGN KEY (`orden_id`) REFERENCES `ordenes` (`id`),
  CONSTRAINT `fk_factura_cliente` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `facturas`
--

LOCK TABLES `facturas` WRITE;
/*!40000 ALTER TABLE `facturas` DISABLE KEYS */;
INSERT INTO `facturas` VALUES (1,NULL,11,NULL,1,'CAE-SIM-1',NULL,8400.00,'2025-12-10 19:00:49',0,'Cuenta Corriente','Cta Cte','clientes/5_fadel/facturas/FAC-1.pdf',5,NULL,NULL,8400.00,NULL,'Hector'),(2,NULL,11,NULL,2,'CAE-SIM-2',NULL,8400.00,'2025-12-10 19:04:14',0,'Cuenta Corriente','Cta Cte','clientes/5_fadel/facturas/FAC-2.pdf',5,NULL,NULL,8400.00,NULL,'Hector'),(3,NULL,1,5,17,'75518302100529','2025-12-31',8400.00,'2025-12-21 12:20:10',0,'Cuenta Corriente','Cta Cte','clientes/11_FADEL_S_A_/facturas/FAC-00000017.pdf',11,'30708142677','CUIT',8400.00,NULL,'Franco');
/*!40000 ALTER TABLE `facturas` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `movimientos_caja`
--

DROP TABLE IF EXISTS `movimientos_caja`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `movimientos_caja` (
  `id` int NOT NULL AUTO_INCREMENT,
  `caja_id` int NOT NULL,
  `fecha` datetime DEFAULT CURRENT_TIMESTAMP,
  `tipo` varchar(10) NOT NULL,
  `monto` decimal(10,2) NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  `metodo_pago` varchar(50) DEFAULT NULL,
  `usuario` varchar(50) DEFAULT 'Sistema',
  `cliente_nombre` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `caja_id` (`caja_id`),
  CONSTRAINT `movimientos_caja_ibfk_1` FOREIGN KEY (`caja_id`) REFERENCES `cajas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `movimientos_caja`
--

LOCK TABLES `movimientos_caja` WRITE;
/*!40000 ALTER TABLE `movimientos_caja` DISABLE KEYS */;
INSERT INTO `movimientos_caja` VALUES (1,1,'2025-12-21 16:10:55','INGRESO',42000.00,'selllos fadel','Efectivo','Franco','FADEL S.A.'),(2,2,'2025-12-22 00:29:58','INGRESO',5.00,'k','Efectivo','Franco','');
/*!40000 ALTER TABLE `movimientos_caja` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ordenes`
--

DROP TABLE IF EXISTS `ordenes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ordenes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cliente_id` int DEFAULT NULL,
  `cliente_nombre` varchar(100) DEFAULT NULL,
  `trabajo_titulo` varchar(100) DEFAULT NULL,
  `descripcion` text,
  `ubicacion_datos` text,
  `estado` varchar(50) DEFAULT 'Pendiente',
  `fecha_ingreso` datetime DEFAULT CURRENT_TIMESTAMP,
  `fecha_entrega` date DEFAULT NULL,
  `monto_total` decimal(10,2) DEFAULT '0.00',
  `sena` decimal(10,2) DEFAULT '0.00',
  `facturar` tinyint(1) DEFAULT '0',
  `usuario` varchar(50) DEFAULT 'Sistema',
  `usuario_estado` varchar(50) DEFAULT NULL,
  `tipo_orden` varchar(20) DEFAULT 'Trabajo',
  `contenido_sello` text,
  `con_recuadro` tinyint(1) DEFAULT '0',
  `fuente_sello` varchar(50) DEFAULT NULL,
  `es_urgente` tinyint(1) DEFAULT '0',
  `costo_extra_urgencia` decimal(10,2) DEFAULT '0.00',
  PRIMARY KEY (`id`),
  KEY `cliente_id` (`cliente_id`),
  CONSTRAINT `ordenes_ibfk_1` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ordenes`
--

LOCK TABLES `ordenes` WRITE;
/*!40000 ALTER TABLE `ordenes` DISABLE KEYS */;
INSERT INTO `ordenes` VALUES (1,NULL,NULL,'Fotocopias A4','200 copias simple faz','jj','Anulado','2025-12-09 16:33:27','2025-12-19',5000.00,0.00,0,'Sistema',NULL,'Trabajo',NULL,0,NULL,0,0.00),(2,NULL,NULL,'Diseño Tarjetas','100 tarjetas personales mate',NULL,'Anulado','2025-12-09 16:33:27','2025-12-12',15000.00,5000.00,0,'Sistema',NULL,'Trabajo',NULL,0,NULL,0,0.00),(3,7,'yyt','tyty','','tyty','Anulado','2025-12-10 16:09:23','2025-12-11',3.00,0.00,0,'Sistema','Hector','Trabajo',NULL,0,NULL,0,0.00),(4,6,'juan pepe','d','','d','Anulado','2025-12-10 16:45:30',NULL,2.00,0.00,0,'Hector','Hector','Trabajo',NULL,0,NULL,0,0.00),(5,7,'yyt','i','','i','Anulado','2025-12-10 17:11:31',NULL,8.00,0.00,0,'Franco','Hector','Trabajo',NULL,0,NULL,0,0.00),(6,6,'juan pepe','2','2','2','Anulado','2025-12-10 17:13:21','2025-12-11',2.00,0.00,0,'Franco','Franco','Trabajo',NULL,0,NULL,0,0.00),(7,8,'llll','asd','asd','asd','Anulado','2025-12-10 17:15:06','2025-12-11',1.00,0.00,0,'Franco','Franco','Trabajo',NULL,0,NULL,0,0.00),(8,5,'fadel','tarjetassssss','a','1','Anulado','2025-12-10 17:30:38','2025-12-11',1.00,0.00,0,'Franco','Franco','Trabajo',NULL,0,NULL,0,0.00),(9,11,'FADEL S.A.','Sello Sello professional 2001','','','Anulado','2025-12-21 15:31:54',NULL,14000.00,0.00,0,'Franco','Franco','Trabajo',NULL,0,NULL,0,0.00),(10,11,'FADEL S.A.','Tarjetas personales','100 doble faz','archivo mail fadel','Anulado','2025-12-21 15:37:42','2025-12-25',35000.00,0.00,0,'Franco','Franco','Trabajo','',0,'',0,0.00),(11,11,'FADEL S.A.','tarh','','das','Anulado','2025-12-21 16:02:51','2025-12-26',333.00,0.00,0,'Franco','Franco','Trabajo',NULL,0,NULL,0,0.00),(12,11,'FADEL S.A.','Sello Sello professional 2001','','','Anulado','2025-12-21 16:04:26','2025-12-26',22000.00,0.00,0,'Franco','Franco','Trabajo',NULL,0,NULL,0,0.00),(13,11,'FADEL S.A.','Sello Sello professional 2001','ssdsd','','Anulado','2025-12-22 00:28:56','2025-12-23',14000.00,0.00,0,'Franco','Franco','Sello','sss',1,'',1,8000.00),(14,11,'FADEL S.A.','Sello Sello professional 2001','','','Anulado','2025-12-22 00:37:08','2025-12-26',14000.00,0.00,0,'Franco','Franco','Sello','hggh',0,'',0,0.00),(15,11,'FADEL S.A.','Sello Sello professional 2001','','','Anulado','2025-12-22 00:53:26',NULL,14000.00,0.00,0,'Franco','Franco','Sello','d',0,'',0,0.00),(16,11,'FADEL S.A.','Sello Sello professional 2001','aaaaaaaaaaaaaaaaaaaaaaaaaaa','','Anulado','2025-12-22 01:08:06','2025-12-31',22000.00,0.00,0,'Franco','Franco','Sello','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',0,'',1,8000.00),(17,11,'FADEL S.A.','Sello Sello professional 2001','ads','','Pendiente','2025-12-22 01:19:11','2025-12-30',22000.00,0.00,0,'Franco',NULL,'Sello','sa',0,'',1,8000.00),(18,11,'FADEL S.A.','tarjetas','','','Anulado','2025-12-22 01:23:00','2025-12-31',15000.00,0.00,0,'Franco','Franco','Trabajo','',0,'',1,15000.00);
/*!40000 ALTER TABLE `ordenes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `productos`
--

DROP TABLE IF EXISTS `productos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `productos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `codigo` varchar(50) DEFAULT NULL,
  `nombre` varchar(100) NOT NULL,
  `categoria` varchar(50) DEFAULT NULL,
  `precio` decimal(10,2) DEFAULT '0.00',
  `costo` decimal(10,2) DEFAULT '0.00',
  `stock_actual` int DEFAULT '0',
  `stock_minimo` int DEFAULT '5',
  `es_servicio` tinyint(1) DEFAULT '0',
  `usuario` varchar(50) DEFAULT 'Sistema',
  `marca` varchar(50) DEFAULT NULL,
  `modelo` varchar(50) DEFAULT NULL,
  `es_insumo` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `productos`
--

LOCK TABLES `productos` WRITE;
/*!40000 ALTER TABLE `productos` DISABLE KEYS */;
INSERT INTO `productos` VALUES (18,'PROFESSIONAL-2001','Sello professional 2001','Sellos',14000.00,0.00,15,5,0,'Franco',NULL,NULL,0),(19,'PROD-997231','Goma Maped','Librería',500.00,0.00,30,5,0,'Franco',NULL,NULL,0),(20,'PROD-024391','Tijera Maped','Librería',4500.00,0.00,2,5,0,'Franco',NULL,NULL,0),(21,'PROD-039902','Diseño basico','Gráfica',15000.00,0.00,0,5,0,'Franco',NULL,NULL,0);
/*!40000 ALTER TABLE `productos` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sesiones_caja`
--

DROP TABLE IF EXISTS `sesiones_caja`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sesiones_caja` (
  `id` int NOT NULL AUTO_INCREMENT,
  `caja_id` int NOT NULL,
  `fecha_apertura` datetime DEFAULT CURRENT_TIMESTAMP,
  `fecha_cierre` datetime DEFAULT NULL,
  `saldo_inicial` decimal(10,2) DEFAULT '0.00',
  `saldo_final_sistema` decimal(10,2) DEFAULT '0.00',
  `saldo_final_real` decimal(10,2) DEFAULT '0.00',
  `diferencia` decimal(10,2) DEFAULT '0.00',
  `estado` varchar(20) DEFAULT 'ABIERTA',
  PRIMARY KEY (`id`),
  KEY `caja_id` (`caja_id`),
  CONSTRAINT `sesiones_caja_ibfk_1` FOREIGN KEY (`caja_id`) REFERENCES `cajas` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sesiones_caja`
--

LOCK TABLES `sesiones_caja` WRITE;
/*!40000 ALTER TABLE `sesiones_caja` DISABLE KEYS */;
INSERT INTO `sesiones_caja` VALUES (1,1,'2025-12-21 16:09:49','2025-12-21 16:11:21',1.00,42001.00,42001.00,0.00,'CERRADA'),(2,2,'2025-12-22 00:29:36',NULL,0.00,0.00,0.00,0.00,'ABIERTA');
/*!40000 ALTER TABLE `sesiones_caja` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `usuarios`
--

DROP TABLE IF EXISTS `usuarios`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `usuarios` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `usuarios`
--

LOCK TABLES `usuarios` WRITE;
/*!40000 ALTER TABLE `usuarios` DISABLE KEYS */;
INSERT INTO `usuarios` VALUES (1,'Franco'),(4,'Hector'),(5,'Javier'),(2,'Nacho'),(3,'Nieves');
/*!40000 ALTER TABLE `usuarios` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2025-12-22  8:06:00
