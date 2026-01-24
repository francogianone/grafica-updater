# 🚀 Guía para Pasar a Producción AFIP

## ✅ Pre-requisitos Completados

- [x] Certificados de producción obtenidos y guardados en `afip/certs/`
- [x] Código actualizado para soportar ambos ambientes
- [x] Script de verificación creado
- [x] Logging mejorado para producción

---

## 📋 Último Paso: Actualizar .env

### Cambio en el archivo `.env`:

```env
# ANTES (Homologación):
AFIP_MODO=HOMOLOGACION

# DESPUÉS (Producción):
AFIP_MODO=PRODUCCION
```

**⚠️ IMPORTANTE:** Este es el ÚNICO cambio necesario para pasar a producción.

---

## 🔍 Verificación Antes de Cambiar

Antes de modificar el `.env`, ejecuta el script de verificación:

```bash
node afip/verificarAmbiente.js
```

Este script te mostrará:
- ✅ Ambiente actual (Homologación/Producción)
- ✅ CUIT configurado
- ✅ Estado de los certificados
- ✅ Fecha de vencimiento del certificado
- ✅ Endpoints AFIP
- ✅ Estado del cache

---

## 🎯 Procedimiento para Pasar a Producción

### 1. Verificar Estado Actual
```bash
node afip/verificarAmbiente.js
```
Debe mostrar: **🟡 HOMOLOGACIÓN**

### 2. Verificar Certificados de Producción
Asegúrate de que existan:
- ✅ `afip/certs/produccion.crt`
- ✅ `afip/certs/produccion.key`

### 3. Editar `.env`
Cambiar la línea:
```env
AFIP_MODO=PRODUCCION
```

### 4. Reiniciar el Servidor
```bash
# Detener el servidor actual (Ctrl+C)
# Luego reiniciar:
npm run start-server
```

### 5. Verificar Modo Producción
Al iniciar el servidor, deberías ver:

```
═══════════════════════════════════════════════════════════
🔧 CONFIGURACIÓN AFIP CARGADA
═══════════════════════════════════════════════════════════
📋 Modo: 🔴 PRODUCCIÓN
🏢 CUIT: 20232754428
📍 Punto de Venta: 5
📂 Certificado: ...\afip\certs\produccion.crt
🔑 Clave privada: ...\afip\certs\produccion.key
🌐 WSAA: https://wsaa.afip.gov.ar/ws/services/LoginCms?wsdl
🌐 WSFE: https://servicios1.afip.gov.ar/wsfev1/service.asmx?WSDL

⚠️  ¡ATENCIÓN! ⚠️
   Estás en modo PRODUCCIÓN
   Las facturas generadas tendrán validez fiscal REAL
═══════════════════════════════════════════════════════════
```

### 6. Verificar con Script
```bash
node afip/verificarAmbiente.js
```
Debe mostrar: **🔴 PRODUCCIÓN**

### 7. Prueba con Factura Real
- Emite una factura de prueba con datos reales
- Verifica que se genere el CAE
- Verifica que llegue a AFIP
- Guarda el PDF y verifica los datos

---

## ⚠️ ADVERTENCIAS DE PRODUCCIÓN

Cuando estés en modo **PRODUCCIÓN**:

### ✅ Las facturas:
- ✅ Son **REALES** y tienen validez fiscal
- ✅ Se registran en AFIP
- ✅ Se asigna CAE oficial
- ✅ Deben entregarse al cliente
- ✅ No se pueden anular fácilmente

### 🚫 NO HACER:
- ❌ NO emitir facturas de prueba en producción
- ❌ NO usar datos ficticios de clientes
- ❌ NO experimentar con importes o tipos de comprobante
- ❌ NO compartir certificados de producción

### ✅ SÍ HACER:
- ✅ Verificar TODOS los datos antes de emitir
- ✅ Backup de base de datos regularmente
- ✅ Guardar todos los PDFs generados
- ✅ Mantener registro de CAEs emitidos
- ✅ Verificar numeración correlativa

---

## 🔄 Volver a Homologación

Si necesitas volver a modo de pruebas:

1. Editar `.env`:
```env
AFIP_MODO=HOMOLOGACION
```

2. Reiniciar el servidor

3. Verificar con: `node afip/verificarAmbiente.js`

---

## 📊 Logging en Producción

Con las mejoras implementadas, verás mensajes claros en cada operación:

```
🔐 Iniciando autenticación WSAA...
   Modo: PRODUCCION
   Endpoint: https://wsaa.afip.gov.ar/ws/services/LoginCms?wsdl
   Enviando solicitud a AFIP...
✅ Autenticación WSAA exitosa
   Token obtenido - Válido hasta: 2026-01-14T15:30:00
```

---

## 🆘 Troubleshooting

### Error: "Certificado no encontrado"
```bash
# Verificar que existan los archivos:
ls afip/certs/produccion.*
```

### Error: "CERTIFICATE_VERIFY_FAILED"
- Certificado expirado o inválido
- Verificar con: `node afip/verificarAmbiente.js`
- Renovar certificado desde AFIP

### Error: "ENOTFOUND" o "ECONNREFUSED"
- Sin conexión a internet
- Firewall bloqueando puertos
- Servidores AFIP caídos (raro)

### Facturas con CAE pero no válidas
- Verificar que `AFIP_MODO=PRODUCCION` en `.env`
- Verificar logs de inicio del servidor
- Confirmar URLs correctas de AFIP

---

## ✅ Checklist Final

Antes de emitir la primera factura real:

- [ ] `.env` actualizado con `AFIP_MODO=PRODUCCION`
- [ ] Servidor reiniciado
- [ ] Verificación exitosa con script
- [ ] Certificados de producción vigentes
- [ ] CUIT y Punto de Venta correctos
- [ ] Backup de base de datos realizado
- [ ] Primera factura será con datos reales
- [ ] Cliente real esperando la factura

---

## 📞 Contacto

Si tienes dudas sobre el proceso, verifica:
1. Logs del servidor al iniciar
2. Resultado del script de verificación
3. Mensajes de error específicos

¡Éxito con el paso a producción! 🚀
