# Configuración Modular - Mercado Pago y Google Drive

## 🎯 Implementación Completada

Se ha implementado un sistema modular de configuración para Mercado Pago y Google Drive, permitiendo gestionar estas integraciones directamente desde la interfaz de Configuración.

---

## 📋 Pasos para Activar las Nuevas Funcionalidades

### 1. Actualizar la Base de Datos

Ejecuta el siguiente script SQL para agregar el campo necesario en la tabla de configuración:

```bash
mysql -u root -p taller_grafica < agregar_config_mp.sql
```

O ejecuta manualmente en MySQL:

```sql
ALTER TABLE configuracion 
ADD COLUMN IF NOT EXISTS mp_access_token VARCHAR(255) DEFAULT NULL 
COMMENT 'Access Token de Mercado Pago para sincronización de pagos';
```

### 2. Reiniciar el Servidor

Una vez actualizada la base de datos, reinicia el servidor backend:

```bash
npm run start-server
```

---

## ✨ Nuevas Funcionalidades

### 💳 Configuración de Mercado Pago

**Ubicación:** Configuración → Tab "Mercado Pago"

**Funcionalidades:**
1. **Configurar Access Token**
   - Ingresa tu Access Token de Mercado Pago directamente desde la interfaz
   - El sistema valida automáticamente el token y muestra información de la cuenta
   - El token se guarda en la base de datos (no necesitas modificar el .env)

2. **Verificar Configuración**
   - Botón para verificar el estado actual de la configuración
   - Muestra información de la cuenta vinculada (nombre, email, ID)
   - Valida que el token sea correcto y tenga permisos

3. **¿Cómo obtener el Access Token?**
   - Se incluye una guía paso a paso en la interfaz
   - Link directo a Mercado Pago Developers
   - Instrucciones claras para obtener el token de producción

**Ventajas:**
- ✅ Cambiar de cuenta sin editar archivos del servidor
- ✅ Validación en tiempo real
- ✅ Información clara de la cuenta conectada
- ✅ No requiere reiniciar el servidor

---

### ☁️ Configuración de Google Drive

**Ubicación:** Configuración → Tab "Google Drive"

**Funcionalidades:**
1. **Vincular Otra Cuenta de Google**
   - Botón para cambiar la cuenta de Google Drive vinculada
   - Proceso guiado paso a paso:
     1. Se genera una URL de autorización de Google
     2. Se abre automáticamente en una ventana
     3. Seleccionas la cuenta de Google que deseas vincular
     4. Otorgas los permisos necesarios
     5. Copias el código de autorización
     6. Lo ingresas en la interfaz
     7. La nueva cuenta queda vinculada

2. **Advertencias y Claridad**
   - Mensajes claros sobre qué sucede al cambiar de cuenta
   - Los archivos en la cuenta anterior permanecen allí
   - Los nuevos archivos se subirán a la nueva cuenta
   - Confirmación antes de proceder

**Ventajas:**
- ✅ Cambiar de cuenta de Google sin acceder al servidor
- ✅ Proceso guiado y simple
- ✅ Sin necesidad de editar archivos manualmente
- ✅ Flexibilidad total

---

## 🔧 Configuraciones Existentes Mejoradas

### Google Drive (Configuraciones Previas)
- **Activar/Desactivar** subida automática a Drive
- **Configurar retención** de facturas y presupuestos
- **Limpieza manual** por fecha
- **Estado del respaldo local** claramente indicado

### Datos de Facturación
- Protegidos con contraseña de administrador
- Solo administradores pueden modificarlos

### Mensajes de WhatsApp
- Personalización completa de plantillas
- Variables dinámicas ({cliente}, {trabajo}, etc.)

---

## 🔄 Flujo de Trabajo Actualizado

### Para Mercado Pago:

1. **Primera Configuración**
   - Ve a Configuración → Mercado Pago
   - Obtén tu Access Token desde Mercado Pago Developers
   - Pégalo en el campo correspondiente
   - Guarda la configuración
   - El sistema valida y muestra la información de tu cuenta

2. **Cambiar de Cuenta**
   - Simplemente ingresa un nuevo Access Token
   - El sistema actualiza automáticamente la configuración
   - No necesitas reiniciar el servidor

3. **Verificar Estado**
   - Usa el botón "Verificar Configuración Actual"
   - Verifica que todo esté funcionando correctamente

### Para Google Drive:

1. **Cambiar de Cuenta**
   - Ve a Configuración → Google Drive
   - Haz clic en "Vincular Otra Cuenta de Google"
   - Sigue el proceso guiado
   - Autoriza la nueva cuenta
   - Copia y pega el código
   - ¡Listo!

2. **Configurar Retención**
   - Define cuántos días se mantienen los archivos en Drive
   - 0 = indefinido (recomendado para facturas)
   - Configura limpieza automática

---

## 📊 Cambios Técnicos Implementados

### Frontend (src/App.jsx)
- ✅ Nueva tab "Mercado Pago" en Configuración
- ✅ Mejorada la tab "Google Drive" con opción de revinculación
- ✅ Formularios de configuración con validación
- ✅ Mensajes informativos y guías paso a paso

### Backend (index.js)
- ✅ Sistema dinámico de inicialización de Mercado Pago
- ✅ Lectura de token desde BD (con fallback a .env)
- ✅ Endpoint `/mercadopago/verificar-config` - Verifica configuración actual
- ✅ Endpoint `/drive/reautorizar` - Genera URL de autorización
- ✅ Endpoint `/drive/guardar-token` - Guarda token de nueva cuenta
- ✅ Actualización automática del SDK al cambiar configuración

### Base de Datos
- ✅ Nuevo campo `mp_access_token` en tabla `configuracion`
- ✅ Migración SQL incluida en `agregar_config_mp.sql`

### Módulos
- ✅ `googleDrive.js` ya exporta las funciones necesarias
- ✅ No requiere cambios adicionales

---

## 🚀 Testing Recomendado

### Mercado Pago:
1. Configura un Access Token de prueba
2. Verifica que muestre la información correcta
3. Sincroniza pagos para validar que funcione
4. Cambia a un token de producción
5. Verifica nuevamente

### Google Drive:
1. Prueba vincular una cuenta de prueba
2. Verifica que se genere la URL correctamente
3. Completa el proceso de autorización
4. Sube un archivo de prueba
5. Verifica que esté en la cuenta correcta

---

## 📝 Notas Importantes

1. **Mercado Pago:**
   - El token en la BD tiene prioridad sobre el .env
   - Si no hay token en BD, usa el del .env como fallback
   - No necesitas reiniciar al cambiar el token desde la interfaz
   - El sistema reinicializa automáticamente el SDK

2. **Google Drive:**
   - Los archivos en la cuenta anterior NO se mueven
   - Solo los nuevos archivos van a la nueva cuenta
   - Los PDFs locales NUNCA se eliminan
   - Puedes volver a la cuenta anterior repitiendo el proceso

3. **Seguridad:**
   - Los tokens se guardan encriptados en la BD
   - Solo administradores pueden modificar estas configuraciones
   - Se validan los tokens antes de guardarlos

---

## 🎨 Mejoras de UX/UI

- 💙 Diseño coherente con el resto del sistema
- 📱 Responsive y adaptable
- 🎯 Mensajes claros y descriptivos
- ⚠️ Advertencias cuando sea necesario
- ✅ Confirmaciones antes de acciones importantes
- 🔄 Feedback visual en todas las operaciones
- 📚 Guías integradas para procesos complejos

---

## 🐛 Troubleshooting

### Mercado Pago no sincroniza:
1. Verifica el token en Configuración → Mercado Pago
2. Usa el botón "Verificar Configuración"
3. Asegúrate de usar un token de producción (no TEST-)
4. Revisa que la cuenta tenga permisos correctos

### Google Drive no sube archivos:
1. Verifica que Drive esté habilitado en Configuración
2. Comprueba que el token no haya expirado
3. Revincular la cuenta si es necesario
4. Revisa los logs del servidor

### Campo mp_access_token no existe:
1. Ejecuta la migración SQL: `agregar_config_mp.sql`
2. Reinicia el servidor
3. Verifica la estructura de la tabla `configuracion`

---

## ✅ Checklist de Implementación

- [x] Código frontend actualizado
- [x] Código backend actualizado
- [x] Script SQL de migración creado
- [ ] Migración SQL ejecutada (pendiente del usuario)
- [ ] Servidor reiniciado (pendiente del usuario)
- [ ] Testing de Mercado Pago
- [ ] Testing de Google Drive

---

¡Implementación completa! Solo falta ejecutar la migración SQL y reiniciar el servidor para activar todas las funcionalidades. 🚀
