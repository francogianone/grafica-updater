require('dotenv').config();
const path = require('path');
const fs = require('fs');

const MODO = process.env.AFIP_MODO || 'HOMOLOGACION';

// Validar CUIT obligatorio
if (!process.env.CUIT_EMPRESA) {
    throw new Error('❌ ERROR: CUIT_EMPRESA no configurado en .env');
}

const CUIT = Number(process.env.CUIT_EMPRESA);
if (isNaN(CUIT) || CUIT <= 0) {
    throw new Error('❌ ERROR: CUIT_EMPRESA inválido en .env');
}

// Rutas certificados
const CERT_PATH = path.join(__dirname, 'afip', 'certs', MODO === 'PRODUCCION' ? 'produccion.crt' : 'homologacion.crt');
const KEY_PATH = path.join(__dirname, 'afip', 'certs', MODO === 'PRODUCCION' ? 'produccion.key' : 'homologacion.key');

// Validar existencia de certificados
if (!fs.existsSync(CERT_PATH)) {
    throw new Error(`❌ ERROR: Certificado no encontrado: ${CERT_PATH}`);
}
if (!fs.existsSync(KEY_PATH)) {
    throw new Error(`❌ ERROR: Clave privada no encontrada: ${KEY_PATH}`);
}

// 🔔 Logging de configuración al cargar
console.log('\n' + '═'.repeat(60));
console.log(`🔧 CONFIGURACIÓN AFIP CARGADA`);
console.log('═'.repeat(60));
console.log(`📋 Modo: ${MODO === 'PRODUCCION' ? '🔴 PRODUCCIÓN' : '🟡 HOMOLOGACIÓN'}`);
console.log(`🏢 CUIT: ${CUIT}`);
console.log(`📍 Punto de Venta: ${process.env.PUNTO_VENTA || 1}`);
console.log(`📂 Certificado: ${CERT_PATH}`);
console.log(`🔑 Clave privada: ${KEY_PATH}`);
console.log(`🌐 WSAA: ${MODO === 'PRODUCCION' ? 'https://wsaa.afip.gov.ar/ws/services/LoginCms?wsdl' : 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms?wsdl'}`);
console.log(`🌐 WSFE: ${MODO === 'PRODUCCION' ? 'https://servicios1.afip.gov.ar/wsfev1/service.asmx?WSDL' : 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx?WSDL'}`);

if (MODO === 'PRODUCCION') {
    console.log('\n⚠️  ¡ATENCIÓN! ⚠️');
    console.log('   Estás en modo PRODUCCIÓN');
    console.log('   Las facturas generadas tendrán validez fiscal REAL');
}
console.log('═'.repeat(60) + '\n');

module.exports = {
    CUIT: CUIT,
    PUNTO_VENTA: Number(process.env.PUNTO_VENTA || 1),
    MODO: MODO,

    // URLs Dinámicas según el modo
    WSDL: {
        WSAA: MODO === 'PRODUCCION' 
            ? 'https://wsaa.afip.gov.ar/ws/services/LoginCms?wsdl' 
            : 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms?wsdl',
            
        WSFE: MODO === 'PRODUCCION' 
            ? 'https://servicios1.afip.gov.ar/wsfev1/service.asmx?WSDL' 
            : 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx?WSDL'
    },

    CERT: CERT_PATH,
    KEY: KEY_PATH
};