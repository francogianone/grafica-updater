/**
 * SERVICIO GOOGLE DRIVE
 * Sube PDFs de facturas/presupuestos a Google Drive y genera links compartidos
 */

const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');

// ==========================================
//  CONFIGURACIÓN (Se carga desde variables de entorno o archivo)
// ==========================================
const CREDENTIALS_PATH = path.join(__dirname, 'google-credentials.json');
const TOKEN_PATH = path.join(__dirname, 'google-token.json');

// IDs de carpetas en Google Drive (se crean automáticamente si no existen)
let FOLDER_FACTURAS_2026 = null;
let FOLDER_PRESUPUESTOS_2026 = null;

// ==========================================
//  AUTENTICACIÓN
// ==========================================
let drive = null;
let authClient = null;

/**
 * Inicializar cliente de Google Drive
 */
async function inicializarDrive() {
    try {
        // Verificar si existen los archivos de credenciales
        if (!fs.existsSync(CREDENTIALS_PATH)) {
            console.warn('⚠️ Google Drive: No se encontró google-credentials.json');
            console.warn('   El sistema funcionará sin respaldo en Drive');
            return false;
        }

        if (!fs.existsSync(TOKEN_PATH)) {
            console.warn('⚠️ Google Drive: No se encontró google-token.json');
            console.warn('   Ve a Configuración → Google Drive para vincular una cuenta');
            return false;
        }

        // Leer credenciales
        const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH));
        const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;

        // Crear cliente OAuth2
        const oAuth2Client = new google.auth.OAuth2(
            client_id,
            client_secret,
            redirect_uris[0]
        );

        const token = JSON.parse(fs.readFileSync(TOKEN_PATH));
        oAuth2Client.setCredentials(token);

        // 🔄 RENOVACIÓN AUTOMÁTICA DE TOKEN
        // Escuchar evento de renovación de token y guardarlo automáticamente
        oAuth2Client.on('tokens', (tokens) => {
            console.log('🔄 Renovando token de Google Drive automáticamente...');
            
            // Si hay refresh_token, incluirlo (solo viene en la primera autorización)
            if (tokens.refresh_token) {
                token.refresh_token = tokens.refresh_token;
            }
            
            // Actualizar access_token y demás datos
            token.access_token = tokens.access_token;
            token.expiry_date = tokens.expiry_date;
            token.scope = tokens.scope;
            token.token_type = tokens.token_type;
            
            // Guardar el token actualizado
            try {
                fs.writeFileSync(TOKEN_PATH, JSON.stringify(token, null, 2));
                console.log('✅ Token de Google Drive renovado y guardado automáticamente');
            } catch (error) {
                console.error('❌ Error guardando token renovado:', error.message);
            }
        });

        authClient = oAuth2Client;
        drive = google.drive({ version: 'v3', auth: oAuth2Client });

        console.log('✅ Google Drive inicializado correctamente');
        console.log('🔄 Renovación automática de token habilitada');
        
        // Crear/obtener carpetas base
        await crearEstructuraCarpetas();
        
        return true;
    } catch (error) {
        // Manejar específicamente el error invalid_grant
        if (error.message && error.message.includes('invalid_grant')) {
            console.error('❌ Google Drive: Token expirado o inválido sin refresh_token');
            console.error('   Solución: Ve a Configuración → Google Drive → Vincular otra cuenta');
            drive = null;
            authClient = null;
            return false;
        }
        
        console.error('❌ Error inicializando Google Drive:', error.message);
        console.error('   El sistema funcionará sin respaldo en Drive');
        drive = null;
        authClient = null;
        return false;
    }
}

/**
 * Generar URL de autenticación (solo primera vez)
 */
function obtenerUrlAutenticacion() {
    const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH));
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;

    const oAuth2Client = new google.auth.OAuth2(
        client_id,
        client_secret,
        redirect_uris[0]
    );

    const authUrl = oAuth2Client.generateAuthUrl({
        access_type: 'offline', // ✅ IMPORTANTE: Obtener refresh_token
        prompt: 'consent', // ✅ Forzar pantalla de consentimiento para obtener refresh_token
        scope: ['https://www.googleapis.com/auth/drive.file']
    });

    return authUrl;
}

/**
 * Guardar token de autenticación
 */
async function guardarToken(code) {
    const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH));
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;

    const oAuth2Client = new google.auth.OAuth2(
        client_id,
        client_secret,
        redirect_uris[0]
    );

    const { tokens } = await oAuth2Client.getToken(code);
    fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));
    console.log('✅ Token guardado en google-token.json');
}

// ==========================================
//  GESTIÓN DE CARPETAS
// ==========================================

/**
 * Crear estructura de carpetas en Drive
 */
async function crearEstructuraCarpetas() {
    try {
        if (!drive) {
            console.warn('⚠️ Google Drive no disponible, omitiendo creación de carpetas');
            return;
        }

        // Buscar carpeta raíz "Facturas Sistema"
        const carpetaRaiz = await buscarOCrearCarpeta('Facturas Sistema', null);
        
        // Crear carpeta 2026
        const carpeta2026 = await buscarOCrearCarpeta('2026', carpetaRaiz);
        
        // Crear subcarpetas
        FOLDER_FACTURAS_2026 = await buscarOCrearCarpeta('Facturas', carpeta2026);
        FOLDER_PRESUPUESTOS_2026 = await buscarOCrearCarpeta('Presupuestos', carpeta2026);
        
        console.log('✅ Estructura de carpetas lista en Google Drive');
    } catch (error) {
        // === CORRECCIÓN AUTOMÁTICA: Si el token expiró, borrar archivo ===
        if (error.message && (error.message.includes('invalid_grant') || error.message.includes('Token de Google Drive expirado'))) {
            console.error('❌ Error con carpeta Facturas Sistema: Token inválido/expirado.');
            console.log('⚠️ Eliminando google-token.json para forzar nueva vinculación...');
            
            try {
                if (fs.existsSync(TOKEN_PATH)) {
                    fs.unlinkSync(TOKEN_PATH);
                    console.log('🗑️ Archivo token eliminado. Reinicia el servidor.');
                }
            } catch (err) {
                console.error('Error borrando token:', err);
            }
        } else {
            console.error('❌ Error creando carpetas:', error.message);
        }
        
        // Desactivar Drive para evitar más errores
        drive = null;
        authClient = null;
    }
}

/**
 * Buscar carpeta por nombre, si no existe la crea
 */
async function buscarOCrearCarpeta(nombreCarpeta, parentId) {
    try {
        if (!drive) {
            throw new Error('Google Drive no inicializado');
        }

        // Buscar si existe
        const query = parentId 
            ? `name='${nombreCarpeta}' and '${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`
            : `name='${nombreCarpeta}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;

        const response = await drive.files.list({
            q: query,
            fields: 'files(id, name)',
            spaces: 'drive'
        });

        if (response.data.files.length > 0) {
            return response.data.files[0].id;
        }

        // No existe, crear
        const fileMetadata = {
            name: nombreCarpeta,
            mimeType: 'application/vnd.google-apps.folder',
            parents: parentId ? [parentId] : []
        };

        const folder = await drive.files.create({
            resource: fileMetadata,
            fields: 'id'
        });

        console.log(`📁 Carpeta creada: ${nombreCarpeta}`);
        return folder.data.id;
    } catch (error) {
        console.error(`❌ Error con carpeta ${nombreCarpeta}:`, error.message);
        throw error;
    }
}

// ==========================================
//  SUBIR ARCHIVOS
// ==========================================

/**
 * Subir factura PDF a Google Drive
 * @param {string} rutaPdfLocal - Ruta local del PDF
 * @param {string} nombreArchivo - Nombre del archivo en Drive
 * @param {boolean} esPresupuesto - Si es presupuesto o factura
 * @returns {Promise<string>} - Link compartido del archivo
 */
async function subirFactura(rutaPdfLocal, nombreArchivo, esPresupuesto = false) {
    try {
        if (!drive) {
            console.warn('⚠️ Google Drive no disponible, omitiendo subida a Drive');
            return null;
        }

        const folderId = esPresupuesto ? FOLDER_PRESUPUESTOS_2026 : FOLDER_FACTURAS_2026;

        if (!folderId) {
            console.warn('⚠️ Carpeta de Drive no disponible, omitiendo subida');
            return null;
        }

        // Metadata del archivo
        const fileMetadata = {
            name: nombreArchivo,
            parents: [folderId]
        };

        // Contenido del archivo
        const media = {
            mimeType: 'application/pdf',
            body: fs.createReadStream(rutaPdfLocal)
        };

        // Subir archivo
        const file = await drive.files.create({
            resource: fileMetadata,
            media: media,
            fields: 'id, name, webViewLink, webContentLink'
        });

        // Hacer el archivo público (cualquiera con el link puede ver)
        await drive.permissions.create({
            fileId: file.data.id,
            requestBody: {
                role: 'reader',
                type: 'anyone'
            }
        });

        console.log(`✅ PDF subido a Drive: ${nombreArchivo}`);
        
        // Retornar link directo de visualización Y el file ID para poder eliminarlo después
        return {
            link: `https://drive.google.com/file/d/${file.data.id}/view`,
            fileId: file.data.id
        };
    } catch (error) {
        console.error('❌ Error subiendo a Google Drive:', error.message);
        throw error;
    }
}

/**
 * Eliminar archivo de Drive (para limpieza automática de presupuestos vencidos)
 * @param {string} fileId - ID del archivo en Google Drive
 */
async function eliminarArchivo(fileId) {
    try {
        if (!drive) {
            console.warn('⚠️ Drive no inicializado, no se puede eliminar');
            return false;
        }
        
        await drive.files.delete({ fileId });
        console.log(`🗑️ Archivo eliminado de Drive: ${fileId}`);
        return true;
    } catch (error) {
        if (error.message && error.message.includes('invalid_grant')) {
            console.warn('⚠️ Token de Drive expirado, omitiendo eliminación');
            return false;
        }
        console.error('❌ Error eliminando archivo:', error.message);
        return false;
    }
}

/**
 * Limpiar archivos vencidos de Google Drive según políticas de retención
 * @param {object} db - Conexión a base de datos
 * @param {number} diasFacturas - Días de retención para facturas (0 = indefinido)
 * @param {number} diasPresupuestos - Días de retención para presupuestos
 */
async function limpiarArchivosVencidos(db, diasFacturas = 0, diasPresupuestos = 7) {
    try {
        if (!drive) {
            console.warn('⚠️ Google Drive no disponible, omitiendo limpieza automática');
            return;
        }

        console.log('🧹 Iniciando limpieza de archivos vencidos en Drive...');
        
        // Solo limpiar presupuestos si diasPresupuestos > 0
        if (diasPresupuestos > 0) {
            const [presupuestos] = await db.query(`
                SELECT id, drive_file_id, nro_comprobante, fecha_subida_drive
                FROM facturas 
                WHERE es_presupuesto = 1 
                  AND drive_file_id IS NOT NULL 
                  AND fecha_subida_drive IS NOT NULL
                  AND DATEDIFF(NOW(), fecha_subida_drive) > ?
            `, [diasPresupuestos]);
            
            console.log(`📋 Presupuestos vencidos encontrados: ${presupuestos.length}`);
            
            for (const p of presupuestos) {
                const eliminado = await eliminarArchivo(p.drive_file_id);
                if (eliminado) {
                    await db.query(
                        'UPDATE facturas SET drive_link = NULL, drive_file_id = NULL WHERE id = ?',
                        [p.id]
                    );
                    console.log(`✅ Presupuesto #${p.nro_comprobante} eliminado de Drive (${Math.floor((Date.now() - new Date(p.fecha_subida_drive)) / (1000*60*60*24))} días)`);
                }
            }
        }
        
        // Limpiar facturas solo si diasFacturas > 0 (0 = indefinido)
        if (diasFacturas > 0) {
            const [facturas] = await db.query(`
                SELECT id, drive_file_id, nro_comprobante, fecha_subida_drive
                FROM facturas 
                WHERE es_presupuesto = 0 
                  AND drive_file_id IS NOT NULL 
                  AND fecha_subida_drive IS NOT NULL
                  AND DATEDIFF(NOW(), fecha_subida_drive) > ?
            `, [diasFacturas]);
            
            console.log(`📄 Facturas vencidas encontradas: ${facturas.length}`);
            
            for (const f of facturas) {
                const eliminado = await eliminarArchivo(f.drive_file_id);
                if (eliminado) {
                    await db.query(
                        'UPDATE facturas SET drive_link = NULL, drive_file_id = NULL WHERE id = ?',
                        [f.id]
                    );
                    console.log(`✅ Factura #${f.nro_comprobante} eliminada de Drive`);
                }
            }
        }
        
        console.log('✅ Limpieza completada');
    } catch (error) {
        console.error('❌ Error en limpieza automática:', error.message);
    }
}

// ==========================================
//  EXPORTAR FUNCIONES
// ==========================================
module.exports = {
    inicializarDrive,
    obtenerUrlAutenticacion,
    guardarToken,
    subirFactura,
    eliminarArchivo,
    limpiarArchivosVencidos
};
