// wsaa.js (CORREGIDO PARA PRODUCCIÓN)
const fs = require('fs');
const soap = require('soap');
const forge = require('node-forge');
const config = require('../afipConfig'); // Importamos la config central

function generarTRA() {
    const now = new Date();
    // Hora Argentina (GMT-3)
    const localNow = new Date(now.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }));
    const from = localNow; 
    // Tiempo de expiración del TRA (configurable, default 30 minutos)
    const TRA_EXPIRATION_MIN = Number(process.env.AFIP_TRA_EXPIRATION) || 30;
    const to = new Date(localNow.getTime() + TRA_EXPIRATION_MIN * 60 * 1000);

    const pad = n => n.toString().padStart(2, '0');
    const format = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    return `<?xml version="1.0" encoding="UTF-8"?>
<loginTicketRequest version="1.0">
  <header>
    <uniqueId>${Math.floor(Date.now() / 1000)}</uniqueId>
    <generationTime>${format(from)}</generationTime>
    <expirationTime>${format(to)}</expirationTime>
  </header>
  <service>wsfe</service>
</loginTicketRequest>`;
}

function firmarTRA_PKCS7(traXml, certPath, keyPath) {
    const certPem = fs.readFileSync(certPath, 'utf8');
    const keyPem = fs.readFileSync(keyPath, 'utf8');
    const cert = forge.pki.certificateFromPem(certPem);
    const key = forge.pki.privateKeyFromPem(keyPem);
    const p7 = forge.pkcs7.createSignedData();
    p7.content = forge.util.createBuffer(traXml, 'utf8');
    p7.addCertificate(cert);
    p7.addSigner({ key, certificate: cert, digestAlgorithm: forge.pki.oids.sha256 });
    p7.sign({ detached: false });
    return forge.util.encode64(forge.asn1.toDer(p7.toAsn1()).getBytes());
}

const xml2js = require('xml2js');

async function loginWSAA() {
    try {
        console.log(`🔐 Iniciando autenticación WSAA...`);
        console.log(`   Modo: ${config.MODO}`);
        console.log(`   Endpoint: ${config.WSDL.WSAA}`);
        
        const tra = generarTRA();
        const cms = firmarTRA_PKCS7(tra, config.CERT, config.KEY);

        console.log(`   Enviando solicitud a AFIP...`);
        const client = await soap.createClientAsync(config.WSDL.WSAA);
        const [result] = await client.loginCmsAsync({ in0: cms });

        const xml = result.loginCmsReturn;
        const parsed = await xml2js.parseStringPromise(xml, { explicitArray: false });
        const resp = parsed.loginTicketResponse;

        console.log(`✅ Autenticación WSAA exitosa`);
        console.log(`   Token obtenido - Válido hasta: ${resp.header.expirationTime}`);

        return {
            token: resp.credentials.token,
            sign: resp.credentials.sign,
            expirationTime: resp.header.expirationTime
        };
    } catch (err) {
        console.error(`❌ Error en autenticación WSAA (${config.MODO}):`, err.message);
        
        // ✅ MEJOR MANEJO
        if (err.message && err.message.includes('alreadyAuthenticated')) {
            console.warn('⚠️ WSAA: Throttling AFIP detectado. Esperando TA en cache...');
            // No re-lanzar, dejar que se use el TA en cache
            return null;
        }
        
        // Otros errores conocidos
        if (err.message && err.message.includes('CERTIFICATE_VERIFY_FAILED')) {
            console.error('❌ Error de certificado AFIP - Posibles causas:');
            console.error('   - Certificado expirado');
            console.error('   - Certificado no corresponde al CUIT');
            console.error('   - Archivo de certificado corrupto');
            throw new Error('Certificado AFIP inválido o expirado');
        }
        
        if (err.message && err.message.includes('ENOTFOUND') || err.message.includes('ECONNREFUSED')) {
            console.error('❌ Error de conexión con AFIP - Posibles causas:');
            console.error('   - Sin conexión a internet');
            console.error('   - Servidores AFIP caídos');
            console.error('   - Firewall bloqueando la conexión');
            throw new Error('No se pudo conectar con los servidores de AFIP');
        }
        
        throw err;
    }
}

module.exports = { loginWSAA };