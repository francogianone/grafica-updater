/**
 * Script de Verificación de Ambiente AFIP
 * 
 * Ejecutar: node afip/verificarAmbiente.js
 * 
 * Verifica la configuración actual de AFIP antes de operar.
 */

const config = require('../afipConfig');
const fs = require('fs');
const path = require('path');

console.log('\n');
console.log('╔' + '═'.repeat(58) + '╗');
console.log('║' + ' '.repeat(15) + '🔍 VERIFICACIÓN AFIP' + ' '.repeat(23) + '║');
console.log('╚' + '═'.repeat(58) + '╝');
console.log();

// Verificar ambiente
const isProduccion = config.MODO === 'PRODUCCION';
console.log('📋 AMBIENTE:');
console.log(`   ${isProduccion ? '🔴 PRODUCCIÓN' : '🟡 HOMOLOGACIÓN'}`);
if (isProduccion) {
    console.log('   ⚠️  Las facturas generadas tendrán VALIDEZ FISCAL REAL');
}
console.log();

// Verificar CUIT
console.log('🏢 CONTRIBUYENTE:');
console.log(`   CUIT: ${config.CUIT}`);
console.log(`   Punto de Venta: ${config.PUNTO_VENTA}`);
console.log();

// Verificar certificados
console.log('📜 CERTIFICADOS:');
console.log(`   Certificado: ${config.CERT}`);
console.log(`   Estado: ${fs.existsSync(config.CERT) ? '✅ Existe' : '❌ NO ENCONTRADO'}`);

if (fs.existsSync(config.CERT)) {
    try {
        const certContent = fs.readFileSync(config.CERT, 'utf8');
        const forge = require('node-forge');
        const cert = forge.pki.certificateFromPem(certContent);
        const notAfter = cert.validity.notAfter;
        const now = new Date();
        const daysUntilExpiry = Math.floor((notAfter - now) / (1000 * 60 * 60 * 24));
        
        console.log(`   Válido hasta: ${notAfter.toLocaleDateString('es-AR')}`);
        if (daysUntilExpiry < 0) {
            console.log(`   ❌ CERTIFICADO VENCIDO hace ${Math.abs(daysUntilExpiry)} días`);
        } else if (daysUntilExpiry < 30) {
            console.log(`   ⚠️  ADVERTENCIA: Vence en ${daysUntilExpiry} días`);
        } else {
            console.log(`   ✅ Vigente (${daysUntilExpiry} días restantes)`);
        }
    } catch (err) {
        console.log(`   ⚠️  Error leyendo certificado: ${err.message}`);
    }
}

console.log();
console.log(`   Clave privada: ${config.KEY}`);
console.log(`   Estado: ${fs.existsSync(config.KEY) ? '✅ Existe' : '❌ NO ENCONTRADA'}`);
console.log();

// Verificar endpoints
console.log('🌐 ENDPOINTS AFIP:');
console.log(`   WSAA: ${config.WSDL.WSAA}`);
console.log(`   WSFE: ${config.WSDL.WSFE}`);
console.log();

// Verificar cache
const cacheFile = path.join(__dirname, 'ta_cache.json');
console.log('💾 CACHE:');
console.log(`   Archivo: ${cacheFile}`);
if (fs.existsSync(cacheFile)) {
    try {
        const cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        const expiration = new Date(cache.expirationTime);
        const now = new Date();
        console.log(`   Estado: ${now < expiration ? '✅ Válido' : '⚠️  Expirado'}`);
        console.log(`   Expira: ${expiration.toLocaleString('es-AR')}`);
    } catch (err) {
        console.log(`   Estado: ⚠️  Error leyendo cache`);
    }
} else {
    console.log(`   Estado: ℹ️  No existe (se creará al autenticar)`);
}
console.log();

// Resumen final
console.log('═'.repeat(60));
if (isProduccion) {
    console.log('⚠️  RECORDATORIO: Estás en modo PRODUCCIÓN');
    console.log('   - Las facturas emitidas son REALES');
    console.log('   - Se envían a AFIP y al cliente');
    console.log('   - Tienen validez fiscal legal');
} else {
    console.log('ℹ️  Estás en modo HOMOLOGACIÓN (Pruebas)');
    console.log('   - Las facturas NO tienen validez fiscal');
    console.log('   - Solo para testing');
}
console.log('═'.repeat(60));
console.log();

// Checklist final
let errores = 0;

if (!fs.existsSync(config.CERT)) {
    console.log('❌ Certificado no encontrado');
    errores++;
}
if (!fs.existsSync(config.KEY)) {
    console.log('❌ Clave privada no encontrada');
    errores++;
}

if (errores > 0) {
    console.log();
    console.log('❌ VERIFICACIÓN FALLIDA: Corrige los errores antes de continuar');
    process.exit(1);
} else {
    console.log('✅ VERIFICACIÓN EXITOSA: Todo listo para operar');
    console.log();
}
