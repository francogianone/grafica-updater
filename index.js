const { FECompUltimoAutorizado, FECAESolicitar } = require('./afip/wsfe');
require('dotenv').config();
const googleDrive = require('./googleDrive'); // 



const { loginWSAA } = require('./afip/wsaa');
const soap = require('soap');


// ⚠️ INTERRUPTOR FISCAL
// false = solo determinar factura legal (NO AFIP)
// true  = emitir factura legal (AFIP real)
const afipConfig = require('./afipConfig');

const EMITIR_AFIP = process.env.EMITIR_AFIP === 'true';
const PUNTO_VENTA = afipConfig.PUNTO_VENTA;
const CUIT_EMPRESA = afipConfig.CUIT;
const INICIO_ACTIVIDADES = process.env.INICIO_ACTIVIDADES || '09/2010';
const AFIP_TIMEOUT = Number(process.env.AFIP_TIMEOUT) || 30000;


const path = require('path');
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const TA_CACHE_PATH = path.join(__dirname, 'afip', 'ta_cache.json');
const { exec } = require('child_process');

const nodemailer = require('nodemailer');


const app = express();
const PORT = 3001;



async function asegurarTA() {
    if (fs.existsSync(TA_CACHE_PATH)) {
        try {
            const raw = fs.readFileSync(TA_CACHE_PATH, 'utf8');
            const ta = JSON.parse(raw);

            if (ta.expirationTime) {
                const exp = new Date(ta.expirationTime);
                if (exp > new Date()) {
                    console.log('♻️ WSAA: usando TA vigente desde cache');
                    return ta;
                } else {
                    console.log('⏰ WSAA: TA vencido, renovando...');
                }
            }
        } catch (e) {
            console.warn('⚠️ WSAA: cache corrupto, regenerando...');
        }
    }

    console.log('🔐 Obteniendo nuevo TA AFIP...');
    const nuevoTA = await loginWSAA();

    if (!nuevoTA) {
        if (fs.existsSync(TA_CACHE_PATH)) {
            console.warn('⚠️ WSAA con throttling, intentando usar TA en cache...');
            const raw = fs.readFileSync(TA_CACHE_PATH, 'utf8');
            const cached = JSON.parse(raw);

            // Validar expiración del token en cache
            if (cached.expirationTime && new Date(cached.expirationTime) > new Date()) {
                console.log('✅ TA en cache aún válido, usando...');
                return cached;
            } else {
                console.error('❌ TA en cache EXPIRADO durante throttling');
                throw new Error('Token AFIP expirado y servicio throttleado. Reintenta en 5 minutos.');
            }
        }
        throw new Error('No hay TA válido y WSAA está throttleado');
    }

    fs.writeFileSync(
        TA_CACHE_PATH,
        JSON.stringify(nuevoTA, null, 2),
        'utf8'
    );

    console.log('✅ Nuevo TA AFIP OK | Vence:', nuevoTA.expirationTime);
    return nuevoTA;
}




// Configuración CORS
app.use(cors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true
}));
app.use(express.json());

(async () => {
    const driveOk = await googleDrive.inicializarDrive();
    if (driveOk) {
        console.log('🚀 Google Drive listo para subir facturas');
    } else {
        console.warn('⚠️ Google Drive NO inicializado. Facturas solo en local.');
    }
})();


// VALIDACIÓN DE CERTIFICADOS
const validarCertificados = () => {
    const { CERT, KEY, MODO } = afipConfig;

    if (!fs.existsSync(CERT)) {
        console.error(`❌ CERTIFICADO NO ENCONTRADO: ${CERT}`);
        console.error(`Ambiente: ${MODO}`);
        process.exit(1);
    }

    if (!fs.existsSync(KEY)) {
        console.error(`❌ CLAVE PRIVADA NO ENCONTRADA: ${KEY}`);
        console.error(`Ambiente: ${MODO}`);
        process.exit(1);
    }

    console.log(`✅ Certificados AFIP validados (${MODO})`);
};

// ===================== TEST AFIP WSFE =====================

app.get('/test/wsfe', async (req, res) => {
    try {
        console.log('🧪 TEST WSFE - OBTENER ÚLTIMO COMPROBANTE');

        const ta = await asegurarTA();

        const { FECompUltimoAutorizado } = require('./afip/wsfe');

        const result = await FECompUltimoAutorizado({
            token: ta.token,
            sign: ta.sign,
            cuit: Number(CUIT_EMPRESA),
            ptoVta: PUNTO_VENTA,
            cbteTipo: 1
        });

        res.json(result);

    } catch (err) {
        console.error('❌ ERROR TEST WSFE:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ===================== TEST AFIP CAE =====================

app.get('/test/cae', async (req, res) => {
    try {
        console.log('🧪 TEST AFIP - SOLICITAR CAE');

        const ta = await asegurarTA();

        const result = await FECAESolicitar({
            token: ta.token,
            sign: ta.sign,
            cuit: Number(CUIT_EMPRESA),

            ptoVta: PUNTO_VENTA,
            cbteTipo: 1,
            cbteDesde: 1,
            cbteHasta: 1,

            docTipo: 80,
            docNro: 30708142677,

            fechaCbte: new Date()
                .toISOString()
                .slice(0, 10)
                .replace(/-/g, ''),

            impNeto: 1000,
            impIVA: 210,
            impTotal: 1210,

            condicionIvaReceptor: 1,
            ivaArray: [{
                Id: 5,
                BaseImp: 1000,
                Importe: 210
            }]
        });


        console.log(
            '✅ CAE RESP:',
            JSON.stringify(result, null, 2)
        );
        res.json(result);

    } catch (err) {
        console.error('❌ ERROR TEST CAE:', err);
        res.status(500).json({ error: err.message });
    }
});

app.get('/test/ultimo', async (req, res) => {
    try {
        const ta = await asegurarTA();

        const result = await FECompUltimoAutorizado({
            token: ta.token,
            sign: ta.sign,
            cuit: Number(CUIT_EMPRESA),
            ptoVta: PUNTO_VENTA,
            cbteTipo: 1
        });

        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});



// CONFIGURACIÓN DE CARPETAS (RUTAS ABSOLUTAS) 
const BASE_DOCS = path.join(__dirname, 'docs');
const DIR_FACTURAS = path.join(BASE_DOCS, 'facturas');
const DIR_PRESUPUESTOS = path.join(BASE_DOCS, 'presupuestos');


[BASE_DOCS, DIR_FACTURAS, DIR_PRESUPUESTOS].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

app.use('/docs', express.static(BASE_DOCS));

//  CONEXIÓN BASE DE DATOS
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS,
    database: process.env.DB_NAME || 'taller_grafica',
    dateStrings: true,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// CONFIGURACIÓN EMAIL
const SHOP_EMAIL = 'frangianone@gmail.com';
const APP_PASSWORD = 'amuz zxfl mush erpr';


//  FUNCIÓN GENERAR PDF 
const generarPDF = async (venta, items, cliente, cantidadCopias = 2) => {
    const [cfg] = await db.query('SELECT * FROM configuracion WHERE id = 1');
    const empresa = cfg[0] || {
        nombre_empresa: 'MI EMPRESA',
        direccion: '-',
        telefono: '-',
        email: 'sin-email@empresa.com',
        cuit: CUIT_EMPRESA
    };

    const INICIO_ACT = INICIO_ACTIVIDADES;
    const EMAIL_EMPRESA = empresa.email || 'sin-email@empresa.com';

    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({ size: 'A4', margin: 25, autoFirstPage: false });

            const nombreClienteFolder = cliente ? `${cliente.id}_${cliente.nombre.replace(/[^a-z0-9]/gi, '_')}` : 'consumidor_final';
            const tipoDoc = venta.es_presupuesto ? 'presupuestos' : 'facturas';
            const relativePath = path.join('clientes', nombreClienteFolder, tipoDoc);
            const absolutePath = path.join(BASE_DOCS, relativePath);

            if (!fs.existsSync(absolutePath)) fs.mkdirSync(absolutePath, { recursive: true });

            const nombreArchivo = `${venta.es_presupuesto ? 'PRE' : 'FAC'}-${String(venta.nro_comprobante).padStart(8, '0')}.pdf`;
            const rutaDisco = path.join(absolutePath, nombreArchivo);
            const rutaWeb = path.join(relativePath, nombreArchivo).replace(/\\/g, '/');

            const stream = fs.createWriteStream(rutaDisco);
            doc.pipe(stream);

            let letra = 'X';
            let codigoCbte = '00';
            if (venta.es_presupuesto) {
                letra = 'P';
            } else {
                if (venta.tipo_comprobante === 1) { letra = 'A'; codigoCbte = '01'; }
                else if (venta.tipo_comprobante === 6) { letra = 'B'; codigoCbte = '06'; }
                else if (venta.tipo_comprobante === 11) { letra = 'C'; codigoCbte = '11'; }
            }

            let fechaEmisionStr = '-';
            if (venta.fecha_emision) {
                const fechaRaw = new Date(venta.fecha_emision);
                const dia = String(fechaRaw.getDate()).padStart(2, '0');
                const mes = String(fechaRaw.getMonth() + 1).padStart(2, '0');
                const anio = fechaRaw.getFullYear();
                fechaEmisionStr = `${dia}/${mes}/${anio}`;
            }

            const dibujarPagina = (tipoCopia) => {
                doc.addPage();
                const topY = 35;

                // Cabecera "ORIGINAL/DUPLICADO"
                doc.fontSize(11).font('Helvetica-Bold').text(tipoCopia, 0, 15, { width: 595, align: 'center' });
                doc.rect(30, topY, 535, 120).stroke();

                // Letra A, B, C, P
                doc.rect(267, topY, 60, 50).fillAndStroke('white', 'black');
                doc.fillColor('black').fontSize(24).font('Helvetica-Bold');
                doc.text(letra, 267, topY + 12, { width: 60, align: 'center' });
                doc.fontSize(8).font('Helvetica-Bold');
                doc.text(`COD. ${codigoCbte}`, 267, topY + 38, { width: 60, align: 'center' });

                doc.moveTo(297, topY + 50).lineTo(297, topY + 120).stroke();

                // Logo y Datos Empresa
                const logoPath = path.join(__dirname, 'assets', 'logo.png');
                let textStartY = topY + 15;

                if (fs.existsSync(logoPath)) {
                    doc.image(logoPath, 40, topY + 5, { width: 120 });
                    textStartY = topY + 50;
                }

                doc.fillColor('black');
                doc.fontSize(10).font('Helvetica-Bold').text(empresa.nombre_empresa, 40, textStartY);
                textStartY += 15;

                doc.fontSize(8).font('Helvetica');
                doc.text(`Dirección: ${empresa.direccion}`, 40, textStartY, { width: 220 });
                const heightDir = doc.heightOfString(`Dirección: ${empresa.direccion}`, { width: 220 });

                doc.text(`Teléfono: ${empresa.telefono}`, 40, textStartY + heightDir + 2);
                doc.text(`Email: ${EMAIL_EMPRESA}`, 40, textStartY + heightDir + 12);
                doc.text(`Cond. IVA: Resp. Inscripto`, 40, textStartY + heightDir + 22);

                // Datos Factura Derecha
                const rightX = 340;
                doc.fontSize(16).font('Helvetica-Bold').text(venta.es_presupuesto ? 'PRESUPUESTO' : 'FACTURA', rightX, topY + 15);
                doc.fontSize(11).text(`N° ${String(venta.punto_venta).padStart(4, '0')}-${String(venta.nro_comprobante).padStart(8, '0')}`, rightX, topY + 35);

                doc.fontSize(9).font('Helvetica');
                doc.text(`Fecha de Emisión: ${fechaEmisionStr}`, rightX, topY + 55);
                doc.text(`CUIT: ${CUIT_EMPRESA}`, rightX, topY + 70);
                doc.text(`Ingresos Brutos: ${CUIT_EMPRESA}`, rightX, topY + 85);
                doc.text(`Inicio de Actividades: ${INICIO_ACTIVIDADES}`, rightX, topY + 100);

                // Datos Cliente
                const cliY = topY + 130;
                doc.rect(30, cliY, 535, 85).fill('#f5f5f5').stroke();
                doc.fillColor('black');

                const cliNombre = cliente ? `${cliente.nombre} ${cliente.apellido || ''}` : 'Consumidor Final';
                const cliCuit = cliente ? (cliente.cuit || cliente.numero_doc || '-') : '-';

                let cliDirFull = '-';
                if (cliente) {
                    cliDirFull = `${cliente.direccion || ''} ${cliente.localidad ? '- ' + cliente.localidad : ''} ${cliente.cp ? '(' + cliente.cp + ')' : ''} ${cliente.provincia ? '- ' + cliente.provincia : ''}`;
                }

                const condIvaMap = { '1': 'Resp. Inscripto', '4': 'Monotributo', '5': 'Consumidor Final', '6': 'Resp. No Inscripto', '3': 'Exento' };
                const cliCondIva = cliente ? (condIvaMap[cliente.condicion_iva] || 'Consumidor Final') : 'Consumidor Final';

                doc.font('Helvetica-Bold').fontSize(9).text('Apellido y Nombre / Razón Social:', 40, cliY + 5);

                doc.font('Helvetica').fontSize(8);
                doc.text(cliNombre, 40, cliY + 15, { width: 240, height: 20 });

                doc.font('Helvetica-Bold').fontSize(9).text('Domicilio:', 40, cliY + 37);
                doc.font('Helvetica').fontSize(8);
                doc.text(cliDirFull, 40, cliY + 47, { width: 240, height: 25 });

                doc.font('Helvetica-Bold').fontSize(9).text('Condición IVA:', 40, cliY + 73);
                doc.font('Helvetica').fontSize(8);
                doc.text(cliCondIva, 155, cliY + 73, { width: 125 });

                const labelDoc = (cliCuit.replace(/\D/g, '').length === 11) ? 'CUIT:' : 'DNI:';

                doc.font('Helvetica-Bold').fontSize(9).text(labelDoc, 310, cliY + 5);
                doc.font('Helvetica').fontSize(8);
                doc.text(String(cliCuit), 350, cliY + 5);

                doc.font('Helvetica-Bold').fontSize(9).text('Condición Venta:', 310, cliY + 25);
                doc.font('Helvetica').fontSize(8);
                doc.text(venta.condicion_venta, 410, cliY + 25);

                // ITEMS (Encabezados)
                let y = cliY + 90;

                doc.rect(30, y, 535, 20).fill('#333');
                doc.fillColor('white').font('Helvetica-Bold');
                doc.text('Cant.', 40, y + 6, { width: 40, align: 'center' });
                doc.text('Descripción', 90, y + 6);
                doc.text('P. Unit.', 380, y + 6, { width: 70, align: 'right' });
                doc.text('Subtotal', 460, y + 6, { width: 90, align: 'right' });

                y += 25;
                doc.fillColor('black').font('Helvetica').fontSize(9);

                const alturaLinea = 18;
                const limiteInferior = 720;

                items.forEach((item, index) => {
                    if (y > limiteInferior) {
                        doc.addPage();
                        y = 50;

                        doc.rect(30, y, 535, 20).fill('#333');
                        doc.fillColor('white').font('Helvetica-Bold');
                        doc.text('Cant.', 40, y + 6, { width: 40, align: 'center' });
                        doc.text('Descripción', 90, y + 6);
                        doc.text('P. Unit.', 380, y + 6, { width: 70, align: 'right' });
                        doc.text('Subtotal', 460, y + 6, { width: 90, align: 'right' });
                        y += 25;
                        doc.fillColor('black').font('Helvetica').fontSize(9);
                    }

                    if (index % 2 === 0) { doc.rect(30, y - 2, 535, 14).fillColor('#f9f9f9').fill(); doc.fillColor('black'); }
                    doc.text(item.cantidad, 40, y, { width: 40, align: 'center' });
                    doc.text(item.descripcion, 90, y, { width: 280 });
                    doc.text(`$ ${parseFloat(item.precio).toFixed(2)}`, 380, y, { width: 70, align: 'right' });
                    doc.text(`$ ${(item.cantidad * item.precio).toFixed(2)}`, 460, y, { width: 90, align: 'right' });
                    y += alturaLinea;
                });

                doc.moveTo(30, y).lineTo(565, y).stroke();
                y += 15;

                // ===============================================
                //       LÓGICA DIFERENCIADA: PRESUPUESTO vs FACTURA
                // ===============================================

                if (venta.es_presupuesto) {
                    // ---- CASO 1: PRESUPUESTO (Solo Total, sin tabla) ----
                    doc.font('Helvetica-Bold').fontSize(14);
                    doc.text(`TOTAL: $ ${parseFloat(venta.importe_total).toFixed(2)}`, 365, y, {
                        width: 200,
                        align: 'right'
                    });
                    y += 25;

                } else {
                    // ---- CASO 2: FACTURA (Tabla de Impuestos Completa) ----
                    // 1. Recalcular Agrupamiento de Alicuotas
                    let ivasPorAlicuota = {};
                    items.forEach(item => {
                        const precioFinal = parseFloat(item.precio);
                        const cantidad = parseInt(item.cantidad) || 1;
                        const alicuota = parseFloat(item.alicuota_iva ?? 21.00);

                        const subtotalItem = precioFinal * cantidad;
                        const ivaItem = subtotalItem * (alicuota / 100);
                        const netoItem = subtotalItem - ivaItem;

                        const keyAlicuota = String(alicuota);
                        if (!ivasPorAlicuota[keyAlicuota]) {
                            ivasPorAlicuota[keyAlicuota] = { neto: 0, iva: 0, subtotal: 0 };
                        }
                        ivasPorAlicuota[keyAlicuota].subtotal += subtotalItem;
                        ivasPorAlicuota[keyAlicuota].iva += ivaItem;
                        ivasPorAlicuota[keyAlicuota].neto += netoItem;
                    });

                    const tieneIva21 = ivasPorAlicuota['21'];
                    const tieneIva10_5 = ivasPorAlicuota['10.5'];
                    const tieneExento = ivasPorAlicuota['0'];

                    // 2. Dibujar Tabla
                    doc.rect(30, y, 535, 15).fill('#333');
                    doc.fillColor('white').font('Helvetica-Bold').fontSize(7);

                    let xPos = 35;
                    const colWidth = 75;

                    doc.text('Gravado 21%', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text('Gravado 10,5%', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text('I.V.A. 21%', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text('I.V.A. 10,5%', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text('Percep. IIBB', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text('No Gravado', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text('TOTAL', xPos, y + 4, { width: colWidth + 10, align: 'center' });

                    y += 15;

                    doc.rect(30, y, 535, 18).stroke();
                    doc.fillColor('black').font('Helvetica').fontSize(9);

                    xPos = 35;
                    doc.text(tieneIva21 ? tieneIva21.neto.toFixed(2) : '0,00', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text(tieneIva10_5 ? tieneIva10_5.neto.toFixed(2) : '0,00', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text(tieneIva21 ? tieneIva21.iva.toFixed(2) : '0,00', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text(tieneIva10_5 ? tieneIva10_5.iva.toFixed(2) : '0,00', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text('0,00', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;
                    doc.text(tieneExento ? tieneExento.neto.toFixed(2) : '0,00', xPos, y + 4, { width: colWidth, align: 'center' }); xPos += colWidth;

                    doc.font('Helvetica-Bold').fontSize(10);
                    doc.text(parseFloat(venta.importe_total).toFixed(2), xPos, y + 3, { width: colWidth + 10, align: 'center' });

                    y += 25;
                }

                // ===============================================

                // DISCLAIMER DE PRESUPUESTO
                if (venta.es_presupuesto) {
                    y += 10;
                    doc.rect(30, y, 535, 50).fill('#6385f8ff').stroke('#6baafcff');
                    doc.fillColor('black').font('Helvetica-Bold').fontSize(9);
                    doc.text('IMPORTANTE:', 40, y + 8);
                    doc.fillColor('black').font('Helvetica').fontSize(8);
                    doc.text(
                        'El presente presupuesto tiene una validez de 7 (siete) días corridos desde la fecha de emisión. ' +
                        'Una vez transcurrido dicho plazo, el presupuesto quedará sujeto a modificaciones sin previo aviso. ' +
                        'Para solicitar un presupuesto actualizado, por favor comuníquese con nosotros.',
                        40, y + 22,
                        { width: 515, align: 'justify', lineGap: 2 }
                    );
                    y += 55;
                }

                // FOOTER DE FACTURA (CAE)
                if (!venta.es_presupuesto && venta.cae) {
                    y += 40;
                    doc.rect(30, y, 535, 45).stroke();
                    doc.font('Helvetica-Bold').fontSize(12).text('ARCA', 40, y + 12);
                    doc.fontSize(8).font('Helvetica').text('Comprobante Autorizado', 40, y + 25);
                    doc.font('Helvetica-Bold').fontSize(11).text('CAE:', 320, y + 10);
                    doc.font('Helvetica').text(venta.cae, 360, y + 10);

                    let vtoFormatted = '-';
                    if (venta.vencimiento_cae) {
                        const v = String(venta.vencimiento_cae).replace(/-/g, '');
                        if (v.length === 8) vtoFormatted = `${v.substring(6, 8)}/${v.substring(4, 6)}/${v.substring(0, 4)}`;
                    }
                    doc.font('Helvetica-Bold').text('Fecha Vto. CAE:', 265, y + 25);
                    doc.font('Helvetica').text(vtoFormatted, 360, y + 25);
                }
            };

            const etiquetas = ['ORIGINAL', 'DUPLICADO', 'TRIPLICADO', 'CUADRUPLICADO', 'QUINTUPLICADO'];
            const totalPaginas = Math.min(Math.max(Number(cantidadCopias) || 1, 1), 5);

            for (let i = 0; i < totalPaginas; i++) {
                dibujarPagina(etiquetas[i] || `COPIA ${i + 1}`);
            }

            doc.end();
            stream.on('finish', () => resolve(rutaWeb));
            stream.on('error', (err) => reject(err));
        } catch (e) { reject(e); }
    });
};




// --- CAJAS: ESTADO Y APERTURA ---
app.get('/cajas/estado', async (req, res) => {
    try {
        const [cajas] = await db.query('SELECT * FROM cajas');
        const cajasConEstado = await Promise.all(cajas.map(async (caja) => {
            const [sesion] = await db.query('SELECT * FROM sesiones_caja WHERE caja_id = ? AND estado = "ABIERTA" ORDER BY id DESC LIMIT 1', [caja.id]);
            let data = { sesion_id: null, saldo_inicial: 0, saldo_calculado_efectivo: 0, fecha_apertura: null };

            if (sesion.length > 0) {
                const s = sesion[0];
                data.sesion_id = s.id;
                data.saldo_inicial = parseFloat(s.saldo_inicial);
                data.fecha_apertura = s.fecha_apertura;

                const [bal] = await db.query(`
                    SELECT 
                        SUM(CASE WHEN tipo='INGRESO' THEN monto ELSE 0 END) as i, 
                        SUM(CASE WHEN tipo='EGRESO' THEN monto ELSE 0 END) as e 
                    FROM movimientos_caja 
                    WHERE caja_id=? AND fecha >= ? AND metodo_pago='Efectivo'`,
                    [caja.id, s.fecha_apertura]
                );

                data.saldo_calculado_efectivo = data.saldo_inicial + (parseFloat(bal[0].i) || 0) - (parseFloat(bal[0].e) || 0);
            }
            return { ...caja, ...data };
        }));
        res.json(cajasConEstado);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/cajas/abrir', async (req, res) => {
    try {
        const { caja_id, saldo_inicial } = req.body;
        const [exist] = await db.query('SELECT * FROM sesiones_caja WHERE caja_id = ? AND estado = "ABIERTA"', [caja_id]);
        if (exist.length > 0) return res.status(400).json({ message: "Ya está abierta" });

        await db.query('INSERT INTO sesiones_caja (caja_id, saldo_inicial, estado, fecha_apertura) VALUES (?, ?, "ABIERTA", NOW())', [caja_id, saldo_inicial]);
        res.json({ message: "Abierta" });
    } catch (err) { res.status(500).json(err); }
});

// --- CAJAS: CERRAR Y EMAIL  ---
app.post('/cajas/cerrar', async (req, res) => {
    try {
        const { caja_id, saldo_final_real, email_copia } = req.body;

        const [ses] = await db.query('SELECT * FROM sesiones_caja WHERE caja_id = ? AND estado = "ABIERTA" ORDER BY id DESC LIMIT 1', [caja_id]);
        if (ses.length === 0) return res.status(400).json({ message: "No hay sesión abierta" });
        const sesion = ses[0];

        const [bal] = await db.query(`SELECT SUM(CASE WHEN tipo='INGRESO' THEN monto ELSE 0 END) as i, SUM(CASE WHEN tipo='EGRESO' THEN monto ELSE 0 END) as e FROM movimientos_caja WHERE caja_id=? AND fecha >= ? AND metodo_pago='Efectivo'`, [caja_id, sesion.fecha_apertura]);
        const saldoTeorico = parseFloat(sesion.saldo_inicial) + (parseFloat(bal[0].i) || 0) - (parseFloat(bal[0].e) || 0);
        const diferencia = parseFloat(saldo_final_real) - saldoTeorico;

        await db.query('UPDATE sesiones_caja SET fecha_cierre=NOW(), saldo_final_sistema=?, saldo_final_real=?, diferencia=?, estado="CERRADA" WHERE id=?', [saldoTeorico, saldo_final_real, diferencia, sesion.id]);

        const [caja] = await db.query('SELECT nombre FROM cajas WHERE id=?', [caja_id]);
        const [movs] = await db.query('SELECT * FROM movimientos_caja WHERE caja_id=? AND fecha >= ? ORDER BY fecha ASC', [caja_id, sesion.fecha_apertura]);

        const [cfg] = await db.query('SELECT email_sistema, password_sistema FROM configuracion WHERE id=1');
        const { email_sistema, password_sistema } = cfg[0] || {};

        if (email_sistema && password_sistema) {
            const tempTransporter = nodemailer.createTransport({
                service: 'gmail',
                auth: { user: email_sistema, pass: password_sistema }
            });

            const totalIngresos = movs.filter(m => m.tipo === 'INGRESO').reduce((sum, m) => sum + Number(m.monto), 0);
            const totalEgresos = movs.filter(m => m.tipo === 'EGRESO').reduce((sum, m) => sum + Number(m.monto), 0);

            const metodosPago = ['Efectivo', 'Debito/NFC', 'Transferencia', 'Transferencia/QR', 'Credito', 'Cheque'];
            const totalesPorMetodo = {};
            metodosPago.forEach(metodo => {
                const ingresos = movs.filter(m => m.metodo_pago === metodo && m.tipo === 'INGRESO').reduce((sum, m) => sum + Number(m.monto), 0);
                const egresos = movs.filter(m => m.metodo_pago === metodo && m.tipo === 'EGRESO').reduce((sum, m) => sum + Number(m.monto), 0);
                const neto = ingresos - egresos;
                if (ingresos > 0 || egresos > 0) {
                    totalesPorMetodo[metodo] = { ingresos, egresos, neto };
                }
            });

            let filas = movs.map(m => {
                const fecha = new Date(m.fecha);
                const fechaStr = fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
                const horaStr = fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
                return `
                <tr style="border-bottom: 1px solid #eee;">
                    <td style="padding: 8px;">${fechaStr} ${horaStr}</td>
                    <td style="padding: 8px; color:${m.tipo === 'INGRESO' ? '#2e7d32' : '#c62828'}; font-weight: bold;">${m.tipo}</td>
                    <td style="padding: 8px;">${m.descripcion}</td>
                    <td style="padding: 8px;">${m.cliente_nombre || '-'}</td>
                    <td style="padding: 8px;">${m.metodo_pago}</td>
                    <td style="padding: 8px; text-align:right; font-weight: bold;">${m.tipo === 'INGRESO' ? '+' : '-'} $${Number(m.monto).toFixed(2)}</td>
                </tr>`;
            }).join('');

            const html = `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <style>
                        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f5f5f5; padding: 20px; }
                        .container { max-width: 800px; margin: 0 auto; background: white; border-radius: 10px; box-shadow: 0 4px 10px rgba(0,0,0,0.1); overflow: hidden; }
                        .header { background: linear-gradient(135deg, #1e88e5 0%, #1565c0 100%); color: white; padding: 30px; text-align: center; }
                        .header h1 { margin: 0; font-size: 2rem; }
                        .header p { margin: 5px 0 0 0; opacity: 0.9; }
                        .content { padding: 30px; }
                        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 25px; }
                        .info-box { background: #f5f5f5; padding: 15px; border-radius: 8px; border-left: 4px solid #1976d2; }
                        .info-box.success { border-left-color: #2e7d32; background: #e8f5e9; }
                        .info-box.warning { border-left-color: #f57c00; background: #fff3e0; }
                        .info-box.danger { border-left-color: #c62828; background: #ffebee; }
                        .info-box label { font-size: 0.85rem; color: #666; display: block; margin-bottom: 5px; }
                        .info-box .value { font-size: 1.5rem; font-weight: bold; color: #333; }
                        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                        thead { background: #1976d2; color: white; }
                        thead th { padding: 12px 8px; text-align: left; font-weight: 600; }
                        tbody tr:hover { background: #f5f5f5; }
                        .footer { background: #f5f5f5; padding: 20px; text-align: center; color: #666; font-size: 0.9rem; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>🔒 Cierre de Caja</h1>
                            <p>${caja[0].nombre}</p>
                            <p>${new Date(sesion.fecha_apertura).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })} - ${new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</p>
                        </div>
                        <div class="content">
                            <div class="info-grid">
                                <div class="info-box">
                                    <label>💰 Saldo Inicial</label>
                                    <div class="value">$${Number(sesion.saldo_inicial).toFixed(2)}</div>
                                </div>
                                <div class="info-box success">
                                    <label>📈 Total Ingresos</label>
                                    <div class="value" style="color: #2e7d32;">+ $${totalIngresos.toFixed(2)}</div>
                                </div>
                                <div class="info-box danger">
                                    <label>📉 Total Egresos</label>
                                    <div class="value" style="color: #c62828;">- $${totalEgresos.toFixed(2)}</div>
                                </div>
                                <div class="info-box">
                                    <label>💵 Saldo Teórico Efectivo</label>
                                    <div class="value">$${saldoTeorico.toFixed(2)}</div>
                                </div>
                                <div class="info-box ${diferencia >= 0 ? 'success' : 'danger'}">
                                    <label>🏦 Saldo Real Efectivo</label>
                                    <div class="value">$${parseFloat(saldo_final_real).toFixed(2)}</div>
                                </div>
                                <div class="info-box ${Math.abs(diferencia) < 0.01 ? 'success' : 'warning'}">
                                    <label>⚖️ Diferencia</label>
                                    <div class="value" style="color: ${diferencia >= 0 ? '#2e7d32' : '#c62828'};">$${diferencia.toFixed(2)}</div>
                                </div>
                            </div>
                            
                            <!-- Resumen por Método de Pago -->
                            <h3 style="margin-top: 30px; color: #1976d2; border-bottom: 2px solid #e0e0e0; padding-bottom: 10px;">💳 Resumen por Método de Pago</h3>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin-bottom: 25px;">
                                ${Object.keys(totalesPorMetodo).map(metodo => {
                const data = totalesPorMetodo[metodo];
                return `
                                    <div style="background: #f5f5f5; padding: 15px; border-radius: 8px; border-left: 4px solid ${data.neto >= 0 ? '#2e7d32' : '#c62828'};">
                                        <div style="font-size: 0.85rem; color: #666; margin-bottom: 5px;">${metodo}</div>
                                        <div style="font-size: 0.75rem; color: #2e7d32;">Ingresos: $${data.ingresos.toFixed(2)}</div>
                                        <div style="font-size: 0.75rem; color: #c62828;">Egresos: $${data.egresos.toFixed(2)}</div>
                                        <div style="font-size: 1.2rem; font-weight: bold; color: ${data.neto >= 0 ? '#2e7d32' : '#c62828'}; margin-top: 5px;">$${data.neto.toFixed(2)}</div>
                                    </div>`;
            }).join('')}
                            </div>
                            
                            <h3 style="margin-top: 30px; color: #1976d2; border-bottom: 2px solid #e0e0e0; padding-bottom: 10px;">📋 Detalle de Movimientos (${movs.length})</h3>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Fecha y Hora</th>
                                        <th>Tipo</th>
                                        <th>Descripción</th>
                                        <th>Cliente</th>
                                        <th>Método</th>
                                        <th style="text-align:right;">Monto</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${filas}
                                </tbody>
                            </table>
                        </div>
                        <div class="footer">
                            <p>📧 Este es un correo automático generado por el Sistema de Gestión</p>
                            <p>${new Date().toLocaleString('es-AR')}</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            const destinatarios = email_copia ? [email_sistema, email_copia] : [email_sistema];
            await tempTransporter.sendMail({ from: `"Sistema" <${email_sistema}>`, to: destinatarios, subject: `Cierre Caja ${caja[0].nombre}`, html });
        }

        res.json({ message: "Cerrada", diferencia });
    } catch (err) { res.status(500).json(err); }
});

// --- MOVIMIENTOS ---
app.get('/movimientos', async (req, res) => {
    try {
        const { caja_id, solo_abierta } = req.query;
        let sql = 'SELECT * FROM movimientos_caja WHERE 1=1';
        let params = [];
        if (caja_id) { sql += ' AND caja_id = ?'; params.push(caja_id); }

        if (solo_abierta === 'true' && caja_id) {
            const [s] = await db.query('SELECT fecha_apertura FROM sesiones_caja WHERE caja_id=? AND estado="ABIERTA" LIMIT 1', [caja_id]);
            if (s.length > 0) { sql += ' AND fecha >= ?'; params.push(s[0].fecha_apertura); }
            else { return res.json([]); }
        }

        sql += ' ORDER BY fecha DESC LIMIT 100';
        const [rows] = await db.query(sql, params);

        // Obtener productos vinculados para cada movimiento
        for (let mov of rows) {
            const [productos] = await db.query(
                'SELECT producto_id, cantidad, nombre_producto as nombre FROM movimientos_caja_productos WHERE movimiento_id = ?',
                [mov.id]
            );
            mov.productos_vinculados = productos;
        }

        res.json(rows);
    } catch (err) { res.status(500).json(err); }
});

app.post('/movimientos', async (req, res) => {
    try {
        const { caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, items_stock, usuario } = req.body;

        const [result] = await db.query('INSERT INTO movimientos_caja (caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, fecha, usuario) VALUES (?,?,?,?,?,?, NOW(), ?)',
            [caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, usuario || 'Sistema']);

        const movimientoId = result.insertId;

        const op = tipo === 'INGRESO' ? '+' : '-';
        await db.query(`UPDATE cajas SET saldo = saldo ${op} ? WHERE id = ?`, [monto, caja_id]);

        if (items_stock && items_stock.length > 0 && tipo === 'INGRESO') {
            for (const item of items_stock) {
                console.log('📦 Procesando producto:', item);
                if (item.id) {
                    await db.query('UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ?', [item.cantidad, item.id]);

                    // Guardar relación movimiento-producto
                    await db.query(
                        'INSERT INTO movimientos_caja_productos (movimiento_id, producto_id, cantidad, nombre_producto) VALUES (?,?,?,?)',
                        [movimientoId, item.id, item.cantidad, item.nombre]
                    );
                } else {
                    console.error('❌ Producto sin ID, no se puede restar stock:', item);
                }
            }
        }
        res.json({ message: 'Ok' });
    } catch (err) { res.status(500).json(err); }
});

app.delete('/movimientos/:id', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM movimientos_caja WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).send("Movimiento no encontrado");
        const mov = rows[0];

        const operador = mov.tipo === 'INGRESO' ? '-' : '+';
        await db.query(`UPDATE cajas SET saldo = saldo ${operador} ? WHERE id = ?`, [mov.monto, mov.caja_id]);

        await db.query('DELETE FROM movimientos_caja WHERE id = ?', [req.params.id]);

        res.json({ message: "Movimiento eliminado y saldo ajustado" });
    } catch (err) { res.status(500).json(err); }
});

app.post('/movimientos/:id/devolver', async (req, res) => {
    try {
        const { es_factura, es_cuenta_corriente, cuenta_id, metodo_devolucion } = req.body;
        const [rows] = await db.query('SELECT * FROM movimientos_caja WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ error: "Movimiento no encontrado" });

        const mov = rows[0];

        // No permitir devolución de EGRESOS
        if (mov.tipo === 'EGRESO') {
            return res.status(400).json({ error: 'No se pueden devolver egresos (salidas de caja)' });
        }

        // Revertir el saldo de caja (operación inversa)
        const operador = mov.tipo === 'INGRESO' ? '-' : '+';
        await db.query(`UPDATE cajas SET saldo = saldo ${operador} ? WHERE id = ?`, [mov.monto, mov.caja_id]);

        // Si es cuenta corriente, restaurar el saldo
        if (es_cuenta_corriente && cuenta_id) {
            await db.query('UPDATE cuentas_corrientes_personales SET saldo_actual = saldo_actual + ? WHERE id = ?', [mov.monto, cuenta_id]);
        }

        // Registrar la devolución como nuevo movimiento negativo con método seleccionado
        const tipoDevolucion = mov.tipo === 'INGRESO' ? 'EGRESO' : 'INGRESO';
        const descripcionDevolucion = `DEVOLUCIÓN: ${mov.descripcion}`;
        const metodoFinal = metodo_devolucion || mov.metodo_pago;

        await db.query(
            'INSERT INTO movimientos_caja (caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, fecha, usuario) VALUES (?,?,?,?,?,?, NOW(), ?)',
            [mov.caja_id, tipoDevolucion, mov.monto, descripcionDevolucion, metodoFinal, mov.cliente_nombre, 'Sistema (Devolución)']
        );

        // Si es Transferencia MP, actualizar estado en tabla transferencias_mp
        const matchMP = mov.descripcion.match(/\(MP-(\d+)\)/i);
        if (matchMP && (mov.metodo_pago === 'Transferencia/QR' || mov.metodo_pago === 'Transferencia')) {
            const idMp = matchMP[1];
            await db.query('UPDATE transferencias_mp SET registrado_en_caja = 0, caja_id = NULL, usuario = NULL, fecha_registro = NULL WHERE id_mp = ?', [idMp]);
            console.log(`✅ Transferencia MP ${idMp} revertida a estado no registrado`);
        }

        // Marcar el movimiento original como devuelto (opcional: agregar campo 'devuelto' en BD)
        await db.query('UPDATE movimientos_caja SET descripcion = CONCAT(descripcion, " [DEVUELTO]") WHERE id = ?', [req.params.id]);

        res.json({
            message: "Movimiento devuelto correctamente",
            advertencia_factura: es_factura ? 'Recuerda emitir Nota de Crédito en AFIP' : null
        });
    } catch (err) {
        console.error('Error en devolución:', err);
        res.status(500).json({ error: err.message });
    }
});


// ===============
//   MERCADO PAGO 
// ================
const https = require('https');
const { MercadoPagoConfig, Payment } = require('mercadopago');

let paymentAPI = null;
let currentMpToken = null;

// Función para inicializar/actualizar Mercado Pago con un token
function inicializarMercadoPago(token) {
    if (!token || token === 'tu_access_token_aqui') {
        paymentAPI = null;
        currentMpToken = null;
        console.warn('⚠️ Mercado Pago no configurado (token vacío o inválido)');
        return false;
    }

    try {
        const client = new MercadoPagoConfig({ accessToken: token });
        paymentAPI = new Payment(client);
        currentMpToken = token;
        console.log('💳 Mercado Pago SDK inicializado');
        return true;
    } catch (error) {
        console.error('❌ Error inicializando Mercado Pago:', error.message);
        paymentAPI = null;
        currentMpToken = null;
        return false;
    }
}

// Función para obtener el token actual (primero de BD, luego de .env)
async function obtenerTokenMP() {
    try {
        const [config] = await db.query('SELECT mp_access_token FROM configuracion WHERE id = 1');
        if (config.length > 0 && config[0].mp_access_token) {
            return config[0].mp_access_token;
        }
    } catch (error) {
        console.error('Error leyendo token MP de BD:', error.message);
    }

    // Fallback a .env
    if (process.env.MP_ACCESS_TOKEN && process.env.MP_ACCESS_TOKEN !== 'tu_access_token_aqui') {
        return process.env.MP_ACCESS_TOKEN;
    }

    return null;
}

// Inicialización inicial (desde .env)
if (process.env.MP_ACCESS_TOKEN && process.env.MP_ACCESS_TOKEN !== 'tu_access_token_aqui') {
    inicializarMercadoPago(process.env.MP_ACCESS_TOKEN);
}

let cachedMpUserId = null;
function getMyMpUserId(accessToken) {
    return new Promise((resolve) => {
        if (cachedMpUserId) return resolve(cachedMpUserId);

        console.log('🔍 Consultando identidad MP...');
        const req = https.request({
            hostname: 'api.mercadopago.com', path: '/users/me', method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        }, res => {
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    if (json.id) {
                        cachedMpUserId = json.id;
                        console.log('✅ Identidad confirmada. Mi ID MP es:', cachedMpUserId);
                        resolve(json.id);
                    } else {
                        console.error('❌ Error API MP:', json);
                        resolve(null);
                    }
                } catch (e) { resolve(null); }
            });
        });
        req.on('error', () => resolve(null));
        req.end();
    });
}



// 2. SINCRONIZAR (GUARDAR EN BD)
app.post('/mercadopago/sincronizar', async (req, res) => {
    try {
        const { fecha_desde, fecha_hasta } = req.body;

        // Obtener token actual (BD o .env)
        const token = await obtenerTokenMP();
        if (!token) {
            return res.status(400).json({ error: 'Mercado Pago no configurado. Configure su Access Token en Configuración.' });
        }

        // Reinicializar SDK si es necesario
        if (currentMpToken !== token) {
            inicializarMercadoPago(token);
        }

        if (!paymentAPI) {
            return res.status(400).json({ error: 'No se pudo inicializar Mercado Pago. Verifique su token.' });
        }

        const myId = await getMyMpUserId(token);
        if (!myId) return res.status(500).json({ error: 'No se pudo identificar tu cuenta MP. Revisa tu Token.' });

        const hoy = new Date().toISOString().split('T')[0];
        const searchParams = {
            range: 'date_approved',
            begin_date: fecha_desde ? `${fecha_desde}T00:00:00.000-03:00` : `${hoy}T00:00:00.000-03:00`,
            end_date: fecha_hasta ? `${fecha_hasta}T23:59:59.000-03:00` : `${hoy}T23:59:59.000-03:00`,
            status: 'approved'
        };

        const payments = await paymentAPI.search({ options: searchParams });

        let ignorados = 0;
        const transferencias = payments.results.filter(p => {
            if (p.status !== 'approved') return false;

            if (p.collector_id != myId) {
                ignorados++;
                return false;
            }

            if (!p.payer || !p.payer.email) {
                ignorados++;
                return false;
            }

            return true;
        });

        let nuevas = 0;
        let actualizadas = 0;

        for (const pBasico of transferencias) {
            const p = await paymentAPI.get({ id: pBasico.id });

            const comision = p.fee_details?.reduce((sum, f) => sum + f.amount, 0) || 0;

            let concepto = p.description;
            if (!concepto || concepto === 'null') {
                if (p.operation_type === 'money_transfer') concepto = 'Transferencia Recibida';
                else if (p.operation_type === 'account_fund') concepto = 'Ingreso Dinero Propio';
                else concepto = 'Cobro MP';
            }

            let cliente_nombre = 'Cliente MP';
            if (p.payer) {
                const first = p.payer.first_name || '';
                const last = p.payer.last_name || '';
                const nombreCompleto = `${first} ${last}`.trim();

                if (nombreCompleto) {
                    cliente_nombre = nombreCompleto;
                } else if (p.payer.email) {
                    cliente_nombre = p.payer.email.split('@')[0];
                }
            }

            const result = await db.query(
                `INSERT INTO transferencias_mp 
                (id_mp, fecha, monto_bruto, comision, monto_neto, concepto, cliente_email, cliente_nombre, estado, metodo) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE estado = VALUES(estado), cliente_nombre = VALUES(cliente_nombre)`,
                [
                    String(p.id),
                    new Date(p.date_approved),
                    p.transaction_amount,
                    comision,
                    p.transaction_amount - comision,
                    concepto,
                    p.payer?.email,
                    cliente_nombre,
                    p.status,
                    p.payment_method_id || p.payment_type_id
                ]
            );

            if (result[0].affectedRows === 1) nuevas++;
            else if (result[0].affectedRows === 2) actualizadas++;
        }

        res.json({ message: 'Sincronización completa', nuevas, actualizadas, ignorados });

    } catch (error) {
        console.error('Error Sync MP:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/mercadopago/historial', async (req, res) => {
    try {
        const { fecha_desde, fecha_hasta, registrado } = req.query;

        let query = 'SELECT * FROM transferencias_mp WHERE 1=1';
        const params = [];

        if (fecha_desde) {
            query += ' AND fecha >= ?';
            params.push(`${fecha_desde} 00:00:00`);
        }
        if (fecha_hasta) {
            query += ' AND fecha <= ?';
            params.push(`${fecha_hasta} 23:59:59`);
        }
        if (registrado !== undefined && registrado !== '') {
            query += ' AND registrado_en_caja = ?';
            params.push(registrado === 'true' ? 1 : 0);
        }

        query += ' ORDER BY fecha DESC';

        const [transferencias] = await db.query(query, params);
        res.json(transferencias);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/mercadopago/registrar-en-caja', async (req, res) => {
    try {
        const { id_mp, monto_neto, concepto, cliente_email, caja_id, usuario } = req.body;
        const [transferencia] = await db.query('SELECT * FROM transferencias_mp WHERE id_mp = ? AND registrado_en_caja = 1', [id_mp]);
        if (transferencia.length > 0) return res.status(400).json({ error: 'Ya fue registrado' });

        await db.query(
            `INSERT INTO movimientos_caja (caja_id, fecha, tipo, monto, descripcion, metodo_pago, usuario, cliente_nombre) 
             VALUES (?, NOW(), 'INGRESO', ?, ?, 'Transferencia/QR', ?, ?)`,
            [caja_id, monto_neto, `${concepto} (MP-${id_mp})`, usuario, cliente_email || 'MP - Sin datos']
        );
        await db.query('UPDATE transferencias_mp SET registrado_en_caja = 1, caja_id = ?, usuario = ?, fecha_registro = NOW() WHERE id_mp = ?', [caja_id, usuario, id_mp]);
        await db.query('UPDATE cajas SET saldo = saldo + ? WHERE id = ?', [monto_neto, caja_id]);
        res.json({ message: 'Registrado en caja exitosamente' });
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// ===== FIN MERCADO PAGO =====

app.get('/mercadopago/config', (req, res) => {
    if (!process.env.MP_ACCESS_TOKEN || process.env.MP_ACCESS_TOKEN === 'tu_access_token_aqui') {
        return res.json({ configurado: false, mensaje: 'Token no configurado' });
    }

    const token = process.env.MP_ACCESS_TOKEN;
    const preview = token.substring(0, 10) + '...' + token.slice(-6);
    const tipo = token.startsWith('TEST-') ? 'PRUEBA' : 'PRODUCCIÓN';

    res.json({
        configurado: true,
        token_preview: preview,
        tipo: tipo,
        longitud: token.length
    });
});

// Verificar configuración de Mercado Pago y obtener info de la cuenta
app.get('/mercadopago/verificar-config', async (req, res) => {
    try {
        // Obtener token actual (BD o .env)
        const token = await obtenerTokenMP();

        if (!token) {
            return res.json({
                configurado: false,
                mensaje: 'Token no configurado. Configura tu Access Token en la sección de Mercado Pago.'
            });
        }

        // Verificar token obteniendo info del usuario
        const myId = await getMyMpUserId(token);

        if (!myId) {
            return res.status(400).json({
                configurado: false,
                error: 'Token inválido o sin permisos. Verifica que sea un Access Token de producción válido.'
            });
        }

        // Obtener información completa del usuario
        const userInfo = await new Promise((resolve) => {
            const req = https.request({
                hostname: 'api.mercadopago.com',
                path: '/users/me',
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            }, apiRes => {
                let data = '';
                apiRes.on('data', chunk => data += chunk);
                apiRes.on('end', () => {
                    try {
                        resolve(JSON.parse(data));
                    } catch (e) {
                        resolve(null);
                    }
                });
            });
            req.on('error', () => resolve(null));
            req.end();
        });

        res.json({
            configurado: true,
            mensaje: 'Mercado Pago configurado correctamente',
            info: userInfo
        });

    } catch (error) {
        console.error('Error verificando MP:', error);
        res.status(500).json({
            configurado: false,
            error: 'Error al verificar la configuración de Mercado Pago'
        });
    }
});







// --- RUTA /VENTAS 
app.post('/ventas', async (req, res) => {
    let connection;

    try {
        let {
            cliente_id,
            items,
            total,
            metodo_pago,
            es_presupuesto,
            condicion_venta,
            caja_id_destino,
            usuario,
            usuario_rol,
            copias,
            descontar_stock,
            imprimir_contado
        } = req.body;

        if (!es_presupuesto && usuario_rol !== 'administrador') {
            return res.status(403).json({
                message: 'Permisos insuficientes. Solo administradores pueden emitir facturas AFIP.'
            });
        }

        const numCopias = Number(copias) || 2;
        const debeDescontarStock = descontar_stock !== false;

        if (condicion_venta === 'Cta Cte' || caja_id_destino === '') {
            caja_id_destino = null;
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        let cliente = null;
        if (cliente_id) {
            const [cli] = await connection.query('SELECT * FROM clientes WHERE id = ?', [cliente_id]);
            cliente = cli[0];
        }

        if (!es_presupuesto && EMITIR_AFIP && cliente_id) {
            if (!cliente.cuit && !cliente.numero_doc) {
                await connection.rollback();
                return res.status(400).json({
                    message: 'Error Fiscal',
                    detalle: 'El cliente no tiene CUIT ni DNI. No se puede facturar.'
                });
            }
        }

        // DATOS FISCALES
        let DocTipo = 99;
        let DocNro = 0;
        let tipoComprobante = 6;
        let condIvaReceptor = 5;

        if (cliente) {
            const documentoLimpio = Number(String(cliente.cuit || cliente.numero_doc || '').replace(/\D/g, '')) || 0;
            DocNro = documentoLimpio;

            if (String(cliente.condicion_iva) === '1') {
                tipoComprobante = 1;
                condIvaReceptor = 1;
                DocTipo = 80;

                // Validar CUIT válido para Factura A
                if (String(documentoLimpio).length !== 11 || documentoLimpio === 0) {
                    return res.status(400).json({
                        message: 'Factura A requiere cliente Responsable Inscripto con CUIT válido (11 dígitos)',
                        detalle: `CUIT inválido: ${cliente.cuit || cliente.numero_doc || 'sin documento'}`
                    });
                }
            } else if (String(cliente.condicion_iva) === '3') {
                tipoComprobante = 6;
                condIvaReceptor = 3;
            } else {
                tipoComprobante = 6;
                condIvaReceptor = Number(cliente.condicion_iva) || 5;
            }

            if (tipoComprobante !== 1) {
                if (String(documentoLimpio).length === 11) {
                    DocTipo = 80;
                } else if (String(documentoLimpio).length >= 7 && String(documentoLimpio).length <= 8) {
                    DocTipo = 96;
                } else {
                    DocTipo = 99;
                    DocNro = 0;
                }
            }
        }

        let netoTotal = 0;
        let ivasPorAlicuota = {};
        const impTotalFinal = Number(total) || 0;

        for (let item of (items || [])) {
            const cant = Number(item.cantidad) || 1;
            const precioFinal = Number(item.precio) || 0;
            const alicuota = Number(item.alicuota_iva) || 21.00;

            const precioNetoUnit = Number((precioFinal / (1 + alicuota / 100)).toFixed(4));
            const netoItem = Number((precioNetoUnit * cant).toFixed(2));
            const ivaItem = Number((netoItem * (alicuota / 100)).toFixed(2));

            netoTotal += netoItem;

            const keyAlicuota = String(alicuota);
            if (!ivasPorAlicuota[keyAlicuota]) {
                ivasPorAlicuota[keyAlicuota] = { neto: 0, iva: 0 };
            }
            ivasPorAlicuota[keyAlicuota].neto += netoItem;
            ivasPorAlicuota[keyAlicuota].iva += ivaItem;
        }

        let ivaTotal = Object.values(ivasPorAlicuota).reduce((acc, obj) => acc + obj.iva, 0);

        const totalCalculado = Number((netoTotal + ivaTotal).toFixed(2));
        const diferencia = Number((impTotalFinal - totalCalculado).toFixed(2));
        if (diferencia !== 0) netoTotal += diferencia;

        let nroComprobanteFinal = 0;
        let cae = null;
        let vtoCae = null;


        if (EMITIR_AFIP && !es_presupuesto) {
            try {
                console.log('🔌 Conectando a AFIP...');
                const ta = await asegurarTA();
                const fechaCbte = new Date().toISOString().slice(0, 10).replace(/-/g, '');

                const ultimoCmp = await FECompUltimoAutorizado({
                    token: ta.token,
                    sign: ta.sign,
                    cuit: Number(CUIT_EMPRESA),
                    ptoVta: PUNTO_VENTA,
                    cbteTipo: tipoComprobante
                });

                // Validar respuesta de AFIP
                if (!ultimoCmp || ultimoCmp.Errors) {
                    const errorMsg = ultimoCmp?.Errors?.Err?.[0]?.Msg || 'Error desconocido';
                    throw new Error(`AFIP rechazó consulta de último comprobante: ${errorMsg}`);
                }

                const ultimoNumero = Number(ultimoCmp.CbteNro) || 0;
                nroComprobanteFinal = ultimoNumero + 1;

                console.log(`📝 Emitiendo Comprobante Nro: ${nroComprobanteFinal} (Tipo: ${tipoComprobante})`);

                const ivaArray = [];
                for (const [alicuotaStr, datos] of Object.entries(ivasPorAlicuota)) {
                    const alicuota = parseFloat(alicuotaStr);
                    let codigoAfip;

                    // Mapeo completo de alícuotas AFIP (Argentina 2026)
                    if (alicuota === 0) codigoAfip = 3;         // Exento
                    else if (alicuota === 2.5) codigoAfip = 9;  // 2.5% (medicamentos, alimentos básicos)
                    else if (alicuota === 5) codigoAfip = 8;    // 5% (libros, diarios, periódicos)
                    else if (alicuota === 10.5) codigoAfip = 4; // 10.5% (servicios básicos, transporte)
                    else if (alicuota === 21) codigoAfip = 5;   // 21% (general)
                    else if (alicuota === 27) codigoAfip = 6;   // 27% (tabaco, bebidas alcohólicas)
                    else {
                        // Error claro para alícuotas no soportadas
                        throw new Error(`Alícuota IVA no soportada: ${alicuota}%. Contacta soporte para actualizar el sistema.`);
                    }

                    ivaArray.push({
                        Id: codigoAfip,
                        BaseImp: Number(datos.neto.toFixed(2)),
                        Importe: Number(datos.iva.toFixed(2))
                    });
                }

                const payloadCAE = {
                    token: ta.token,
                    sign: ta.sign,
                    cuit: Number(CUIT_EMPRESA),
                    ptoVta: PUNTO_VENTA,
                    cbteTipo: tipoComprobante,
                    cbteDesde: nroComprobanteFinal,
                    cbteHasta: nroComprobanteFinal,
                    docTipo: DocTipo,
                    docNro: DocNro,
                    impTotal: Number(impTotalFinal.toFixed(2)),
                    impNeto: Number(netoTotal.toFixed(2)),
                    impIVA: Number(ivaTotal.toFixed(2)),
                    fechaCbte: fechaCbte,
                    condicionIvaReceptor: condIvaReceptor,
                    ivaArray: ivaArray
                };

                const caeAprobado = await Promise.race([
                    FECAESolicitar(payloadCAE),
                    new Promise((_, reject) =>
                        setTimeout(() => reject(new Error(`⏱️ Timeout: AFIP tardó demasiado (${AFIP_TIMEOUT / 1000}s)`)), AFIP_TIMEOUT)
                    )
                ]);

                // Logs sensibles solo en homologación
                if (afipConfig.MODO !== 'PRODUCCION') {
                    console.log('📋 RESPUESTA AFIP CRUDA COMPLETA:', JSON.stringify(caeAprobado, null, 2));
                }

                if (caeAprobado?.FeDetResp?.FECAEDetResponse?.[0]) {
                    const respuesta = caeAprobado.FeDetResp.FECAEDetResponse[0];

                    if (afipConfig.MODO !== 'PRODUCCION') {
                        console.log('📋 FECAEDetResponse[0]:', JSON.stringify(respuesta, null, 2));
                    }

                    if (respuesta.Resultado === 'A' && respuesta.CAE && respuesta.CAEFchVto) {
                        cae = respuesta.CAE;
                        const vtoStr = respuesta.CAEFchVto;
                        vtoCae = `${vtoStr.substring(0, 4)}-${vtoStr.substring(4, 6)}-${vtoStr.substring(6, 8)}`;

                        console.log(`✅ AFIP APROBADO: CAE ${cae}, Vencimiento: ${vtoCae}`);

                        await connection.query(
                            `INSERT INTO afip_intentos_emision (factura_id, tipo_comprobante, nro_comprobante, fecha_intento, estado, respuesta_afip, cae, vto_cae, usuario)
                            VALUES (?, ?, ?, NOW(), 'APROBADO', ?, ?, ?, ?)`,
                            [null, tipoComprobante, nroComprobanteFinal, JSON.stringify(respuesta), cae, vtoCae, usuario]
                        );
                    } else if (respuesta.Resultado === 'R') {
                        let msgError = 'AFIP RECHAZÓ: ';

                        // AFIP estructura: { Observaciones: { Obs: [{ Code, Msg }] } }
                        if (respuesta.Observaciones?.Obs && Array.isArray(respuesta.Observaciones.Obs) && respuesta.Observaciones.Obs.length > 0) {
                            const obs = respuesta.Observaciones.Obs[0];
                            msgError += `(${obs.Code}) ${obs.Msg}`;
                            // Si hay múltiples observaciones, agregarlas
                            if (respuesta.Observaciones.Obs.length > 1) {
                                msgError += ' | Otras: ' + respuesta.Observaciones.Obs.slice(1).map(o => `(${o.Code}) ${o.Msg}`).join(', ');
                            }
                        } else if (caeAprobado?.Errors?.Err) {
                            // Errores globales de AFIP
                            const errores = Array.isArray(caeAprobado.Errors.Err) ? caeAprobado.Errors.Err : [caeAprobado.Errors.Err];
                            msgError += errores.map(e => `(${e.Code}) ${e.Msg}`).join(', ');
                        } else if (respuesta.Observaciones) {
                            // Fallback para estructuras inesperadas
                            msgError += JSON.stringify(respuesta.Observaciones);
                        } else {
                            msgError += `Resultado: ${respuesta.Resultado} - Sin observaciones detalladas`;
                        }

                        console.error(`❌ ${msgError}`);

                        await connection.query(
                            `INSERT INTO afip_intentos_emision (tipo_comprobante, nro_comprobante, fecha_intento, estado, respuesta_afip, observaciones, usuario)
                            VALUES (?, ?, NOW(), 'RECHAZADO', ?, ?, ?)`,
                            [tipoComprobante, nroComprobanteFinal, JSON.stringify(caeAprobado), msgError, usuario]
                        );

                        throw new Error(msgError);
                    } else {
                        console.error('❌ RESPUESTA AFIP DESCONOCIDA - Resultado:', respuesta.Resultado);
                        if (afipConfig.MODO !== 'PRODUCCION') {
                            console.error('❌ RESPUESTA COMPLETA:', JSON.stringify(caeAprobado, null, 2));
                        }
                        throw new Error(`Respuesta inesperada de AFIP: ${respuesta.Resultado}`);
                    }
                } else {
                    console.error('❌ RESPUESTA AFIP MALFORMADA - FeDetResp no encontrado');
                    if (afipConfig.MODO !== 'PRODUCCION') {
                        console.error('❌ RESPUESTA CRUDA:', JSON.stringify(caeAprobado, null, 2));
                    }
                    throw new Error('Respuesta AFIP malformada o vacía');
                }

            } catch (errAFIP) {
                console.error('❌ ERROR AFIP:', errAFIP.message);

                try {
                    await connection.query(
                        `INSERT INTO afip_intentos_emision (tipo_comprobante, nro_comprobante, fecha_intento, estado, observaciones, usuario)
                        VALUES (?, ?, NOW(), 'ERROR_CONEXION', ?, ?)`,
                        [tipoComprobante, nroComprobanteFinal, errAFIP.message, usuario]
                    );
                } catch (e) { console.warn('⚠️ No se pudo registrar intento fallido'); }

                await connection.rollback();
                return res.status(500).json({
                    message: 'Error al emitir factura en AFIP. Contacta soporte.',
                    detalle: errAFIP.message
                });
            }
        } else {
            if (es_presupuesto) {
                const [row] = await connection.query('SELECT MAX(nro_comprobante) as max FROM facturas WHERE es_presupuesto = 1');
                nroComprobanteFinal = (row[0].max || 0) + 1;
                console.log(`📝 MODO LOCAL - PRESUPUESTO: Número global asignado ${nroComprobanteFinal}`);
            } else {
                // SINCRONIZAR CON AFIP SIEMPRE para evitar duplicados al activar EMITIR_AFIP
                try {
                    console.log('🔄 Consultando próximo número a AFIP (sin emitir CAE)...');
                    const ta = await asegurarTA();
                    const ultimoCmp = await FECompUltimoAutorizado({
                        token: ta.token,
                        sign: ta.sign,
                        cuit: Number(CUIT_EMPRESA),
                        ptoVta: PUNTO_VENTA,
                        cbteTipo: tipoComprobante
                    });

                    // Validar respuesta de AFIP
                    if (!ultimoCmp || ultimoCmp.Errors) {
                        const errorMsg = ultimoCmp?.Errors?.Err?.[0]?.Msg || 'Error desconocido';
                        throw new Error(`AFIP rechazó consulta: ${errorMsg}`);
                    }

                    const ultimoNumero = Number(ultimoCmp.CbteNro) || 0;
                    nroComprobanteFinal = ultimoNumero + 1;
                    console.log(`📝 MODO LOCAL - FACTURA: Número sincronizado con AFIP ${nroComprobanteFinal}`);
                } catch (errConsulta) {
                    console.warn(`⚠️ No se pudo consultar AFIP: ${errConsulta.message}`);
                    console.warn('⚠️ Usando numeración local (puede causar duplicados al activar AFIP)');
                    const [row] = await connection.query('SELECT MAX(nro_comprobante) as max FROM facturas WHERE tipo_comprobante = ? AND es_presupuesto = 0', [tipoComprobante]);
                    nroComprobanteFinal = (row[0].max || 0) + 1;
                    console.log(`📝 MODO LOCAL - FACTURA: Número local asignado ${nroComprobanteFinal}`);
                }
            }
        }

        if (EMITIR_AFIP && !es_presupuesto && !cae) {
            await connection.rollback();
            return res.status(500).json({
                message: 'No se pudo obtener CAE de AFIP. Factura no emitida.',
                detalle: 'Intenta nuevamente o contacta soporte.'
            });
        }

        const insertQuery = `
            INSERT INTO facturas (
                tipo_comprobante, punto_venta, nro_comprobante, 
                importe_total, fecha_emision, es_presupuesto, 
                metodo_pago, condicion_venta, cliente_id, saldo, 
                caja_id, usuario, cuit_cliente, tipo_doc_cliente,
                cae, vto_cae
            ) VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const [resInsert] = await connection.query(insertQuery, [
            tipoComprobante, PUNTO_VENTA, nroComprobanteFinal,
            impTotalFinal, es_presupuesto ? 1 : 0,
            metodo_pago, condicion_venta, cliente_id || null,
            0, caja_id_destino, usuario || 'Sistema',
            cliente ? cliente.cuit : null,
            cliente ? cliente.tipo_doc : null,
            cae, vtoCae
        ]);

        const facturaId = resInsert.insertId;

        for (const item of items) {
            let alicuotaUtilizada = 0;
            if (item.precioBase && parseFloat(item.precioBase) > 0) {
                alicuotaUtilizada = ((parseFloat(item.precio) / parseFloat(item.precioBase)) - 1) * 100;
            }
            // Corregir redondeo pequeño js
            alicuotaUtilizada = Math.round(alicuotaUtilizada * 100) / 100;

            await connection.query(
                `INSERT INTO detalle_facturas (factura_id, producto_id, descripcion, cantidad, precio_unitario, subtotal, alicuota_iva, modo_calculo, alicuota_utilizada) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [facturaId, item.id || null, item.descripcion, item.cantidad, item.precio, (item.cantidad * item.precio), item.alicuota_iva || 21.00, item.modoCalculo || 'iva_real', alicuotaUtilizada]
            );
            if (!es_presupuesto && item.id && debeDescontarStock) {
                await connection.query('UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ? AND es_servicio = 0', [item.cantidad, item.id]);
            }
        }

        if (condicion_venta === 'Cta Cte') {
            await connection.query('UPDATE facturas SET saldo = ? WHERE id = ?', [impTotalFinal, facturaId]);
        } else if (caja_id_destino) {
            await connection.query(
                `INSERT INTO movimientos_caja (caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, fecha, usuario) VALUES (?, 'INGRESO', ?, ?, ?, ?, NOW(), ?)`,
                [caja_id_destino, impTotalFinal, `Venta #${nroComprobanteFinal}`, metodo_pago, cliente ? cliente.nombre : 'Consumidor Final', usuario || 'Sistema']
            );
            await connection.query('UPDATE cajas SET saldo = saldo + ? WHERE id = ?', [impTotalFinal, caja_id_destino]);
        }

        const condicionImpresa = imprimir_contado ? 'Contado' : condicion_venta;

        const ventaObjeto = {
            nro_comprobante: nroComprobanteFinal,
            importe_total: impTotalFinal,
            punto_venta: PUNTO_VENTA,
            tipo_comprobante: tipoComprobante,
            es_presupuesto: es_presupuesto,
            condicion_venta: condicionImpresa,
            cae,
            vencimiento_cae: cae ? vtoCae.replace(/-/g, '') : null,
            fecha_emision: new Date()
        };

        const rutaWeb = await generarPDF(ventaObjeto, items, cliente, numCopias);
        await connection.query('UPDATE facturas SET ruta_pdf = ? WHERE id = ?', [rutaWeb, facturaId]);

        let driveLink = null;
        let driveFileId = null;

        const [configDrive] = await connection.query('SELECT drive_habilitado FROM configuracion LIMIT 1');
        const driveHabilitado = configDrive.length > 0 && configDrive[0].drive_habilitado;

        if (driveHabilitado) {
            try {
                const nombreClienteFolder = cliente ? `${cliente.id}_${cliente.nombre.replace(/[^a-z0-9]/gi, '_')}` : 'consumidor_final';
                const tipoDoc = es_presupuesto ? 'presupuestos' : 'facturas';
                const nombreArchivo = `${es_presupuesto ? 'PRE' : 'FAC'}-${String(nroComprobanteFinal).padStart(8, '0')}.pdf`;
                const rutaPdfLocal = path.join(BASE_DOCS, 'clientes', nombreClienteFolder, tipoDoc, nombreArchivo);

                const resultado = await googleDrive.subirFactura(rutaPdfLocal, nombreArchivo, es_presupuesto);

                if (resultado) {
                    driveLink = resultado.link;
                    driveFileId = resultado.fileId;
                    await connection.query(
                        'UPDATE facturas SET drive_link = ?, drive_file_id = ?, fecha_subida_drive = NOW() WHERE id = ?',
                        [driveLink, driveFileId, facturaId]
                    );
                    console.log(`✅ PDF subido a Drive: ${driveLink}`);
                }
            } catch (driveError) {
                console.warn('⚠️ No se pudo subir a Drive (continuando con PDF local):', driveError.message);
            }
        } else {
            console.log('ℹ️ Google Drive deshabilitado en configuración, solo guardando PDF local');
        }

        await connection.commit();
        res.json({
            message: 'Venta exitosa',
            nro: nroComprobanteFinal,
            id: facturaId,
            ruta_pdf: rutaWeb,
            drive_link: driveLink
        });

    } catch (err) {
        if (connection) await connection.rollback();
        console.error("❌ ERROR EN VENTA:", err);
        res.status(500).json({ message: err.message });
    } finally {
        if (connection) connection.release();
    }
});





// --- ÓRDENES ---
app.get('/ordenes', async (req, res) => {
    try {
        const [r] = await db.query(`
            SELECT o.*, c.nombre as cliente_nombre, 
            COALESCE(o.saldo_pendiente, o.monto_total - COALESCE(o.sena, 0)) as saldo_pendiente 
            FROM ordenes o 
            LEFT JOIN clientes c ON o.cliente_id=c.id 
            ORDER BY id DESC
        `);
        res.json(r);
    } catch (e) { res.status(500).json(e) }
});

// Obtener detalles
app.get('/ordenes/:id/sellos', async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM ordenes_sellos WHERE orden_id=?', [req.params.id]); res.json(rows); } catch (e) { res.status(500).json(e); }
});
app.get('/ordenes/:id/trabajos', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM ordenes_trabajos WHERE orden_id=?', [req.params.id]);
        res.json(rows);
    } catch (e) { res.status(500).json(e); }
});

//  POST ORDENES 
app.post('/ordenes', async (req, res) => {
    let connection;
    try {
        const {
            clienteId, clienteNombre, trabajoTitulo, descripcion, ubicacionDatos,
            estado, montoTotal, sena, fechaEntrega, facturar, usuario, tipo_orden,
            es_urgente, costo_extra_urgencia,
            sellos, trabajos, adicionales
        } = req.body;

        const montoTotalParsed = parseFloat(montoTotal || 0);
        const senaParsed = parseFloat(sena || 0);

        if (senaParsed > montoTotalParsed) {
            return res.status(400).json({
                error: `Seña no puede ser mayor al monto total ($${montoTotalParsed})`
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        let warningStock = null;

        const saldoPendiente = montoTotalParsed - senaParsed;
        const [resOrden] = await connection.query(
            `INSERT INTO ordenes (
                cliente_id, cliente_nombre, trabajo_titulo, descripcion, ubicacion_datos, estado, fecha_ingreso, fecha_entrega, 
                monto_total, sena, saldo_pendiente, facturar, usuario, tipo_orden, es_urgente, costo_extra_urgencia
            ) VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                clienteId, clienteNombre, trabajoTitulo, descripcion, ubicacionDatos || '', estado || 'Pendiente', fechaEntrega || null,
                montoTotalParsed, senaParsed, saldoPendiente, facturar ? 1 : 0, usuario || 'Sistema',
                tipo_orden || 'Grafica', es_urgente ? 1 : 0, costo_extra_urgencia || 0
            ]
        );
        const ordenId = resOrden.insertId;

        if (tipo_orden === 'Sello') {
            if (sellos && sellos.length > 0) {
                for (const s of sellos) {
                    const [prod] = await connection.query('SELECT * FROM productos WHERE id = ?', [s.modeloId]);
                    const nombreProd = prod.length > 0 ? prod[0].nombre : 'Sello Personalizado';
                    const precio = prod.length > 0 ? prod[0].precio : 0;

                    if (prod.length > 0) {
                        if (prod[0].stock_actual <= 0) warningStock = `⚠️ Stock bajo en: ${nombreProd}`;
                        // RESTAR STOCK DEL SELLO (producto terminado)
                        await connection.query('UPDATE productos SET stock_actual = stock_actual - 1 WHERE id = ?', [s.modeloId]);
                    }
                    await connection.query(
                        `INSERT INTO ordenes_sellos (orden_id, producto_id, nombre_producto, contenido, fuente, con_recuadro, precio) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [ordenId, s.modeloId, nombreProd, s.contenido, s.fuente, s.conRecuadro ? 1 : 0, precio]
                    );
                }
            }
            if (adicionales && adicionales.length > 0) {
                for (const a of adicionales) {
                    if (a.productoId) {
                        await connection.query('UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ?', [a.cantidad, a.productoId]);
                    }
                    await connection.query(
                        `INSERT INTO ordenes_trabajos (orden_id, producto_id, nombre_producto, detalle, precio, tipo_item) VALUES (?, ?, ?, ?, ?, 'extra')`,
                        [ordenId, a.productoId || null, a.nombreProducto, `Cant: ${a.cantidad} - ${a.detalle || ''}`, a.precio]
                    );
                }
            }
        }

        if (tipo_orden === 'Grafica') {
            if (trabajos && trabajos.length > 0) {
                for (const t of trabajos) {
                    let nombreItem = t.nombreProducto || 'Trabajo General';
                    let precioItem = t.precio || 0;
                    if (t.productoId) {
                        const [p] = await connection.query('SELECT nombre, precio FROM productos WHERE id=?', [t.productoId]);
                        if (p.length > 0) { nombreItem = p[0].nombre; }
                    }
                    const medidasJson = JSON.stringify(t.medidas || []);

                    await connection.query(
                        `INSERT INTO ordenes_trabajos (orden_id, producto_id, nombre_producto, detalle, ruta_archivo, precio, tipo_item, datos_json) VALUES (?, ?, ?, ?, ?, ?, 'trabajo', ?)`,
                        [ordenId, t.productoId || null, nombreItem, t.detalle, t.ruta || '', precioItem, medidasJson]
                    );
                }
            }

            if (adicionales && adicionales.length > 0) {
                for (const a of adicionales) {
                    if (a.productoId) {
                        await connection.query('UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ?', [a.cantidad, a.productoId]);
                    }
                    await connection.query(
                        `INSERT INTO ordenes_trabajos (orden_id, producto_id, nombre_producto, detalle, precio, tipo_item) VALUES (?, ?, ?, ?, ?, 'extra')`,
                        [ordenId, a.productoId || null, a.nombreProducto, `Cant: ${a.cantidad} - ${a.detalle || ''}`, a.precio]
                    );
                }
            }
        }

        await connection.commit();
        res.json({
            msg: 'Ok',
            id: ordenId,
            warning: warningStock
        });

    } catch (e) {
        if (connection) await connection.rollback();
        console.error(e);
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});


// PUT ORDENES 
app.put('/ordenes/:id', async (req, res) => {
    let connection;
    try {
        const {
            clienteId, clienteNombre, trabajoTitulo, descripcion, ubicacionDatos,
            fechaEntrega, montoTotal, sena, facturar, tipo_orden,
            es_urgente, costo_extra_urgencia,
            sellos, trabajos, adicionales
        } = req.body;

        const montoTotalParsed = parseFloat(montoTotal || 0);
        const senaParsed = parseFloat(sena || 0);

        if (senaParsed > montoTotalParsed) {
            return res.status(400).json({
                error: `Seña no puede ser mayor al monto total ($${montoTotalParsed})`
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const saldoPendiente = montoTotalParsed - senaParsed;

        await connection.query(
            `UPDATE ordenes SET 
                cliente_id=?, cliente_nombre=?, trabajo_titulo=?, descripcion=?, ubicacion_datos=?, 
                fecha_entrega=?, monto_total=?, sena=?, saldo_pendiente=?, facturar=?, tipo_orden=?, 
                es_urgente=?, costo_extra_urgencia=? 
            WHERE id=?`,
            [
                clienteId, clienteNombre, trabajoTitulo, descripcion, ubicacionDatos || '',
                fechaEntrega || null, montoTotalParsed, senaParsed, saldoPendiente, facturar ? 1 : 0, tipo_orden,
                es_urgente ? 1 : 0, costo_extra_urgencia, req.params.id
            ]
        );

        if (tipo_orden === 'Sello') {
            await connection.query('DELETE FROM ordenes_sellos WHERE orden_id=?', [req.params.id]);
            await connection.query('DELETE FROM ordenes_trabajos WHERE orden_id=? AND tipo_item="extra"', [req.params.id]);

            if (sellos && sellos.length > 0) {
                for (const s of sellos) {
                    let nombreProd = s.nombre_producto || 'Sello';
                    let precio = s.precio || 0;
                    if (s.modeloId) {
                        const [p] = await connection.query('SELECT nombre, precio FROM productos WHERE id=?', [s.modeloId]);
                        if (p.length > 0) { nombreProd = p[0].nombre; precio = p[0].precio; }
                    }
                    await connection.query(
                        `INSERT INTO ordenes_sellos (orden_id, producto_id, nombre_producto, contenido, fuente, con_recuadro, precio) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [req.params.id, s.modeloId, nombreProd, s.contenido, s.fuente, s.conRecuadro ? 1 : 0, precio]
                    );
                }
            }
            if (adicionales && adicionales.length > 0) {
                for (const a of adicionales) {
                    await connection.query(
                        `INSERT INTO ordenes_trabajos (orden_id, producto_id, nombre_producto, detalle, precio, tipo_item) VALUES (?, ?, ?, ?, ?, 'extra')`,
                        [req.params.id, a.productoId || null, a.nombreProducto, `Cant: ${a.cantidad} - ${a.detalle || ''}`, a.precio, 'extra']
                    );
                }
            }

        } else if (tipo_orden === 'Grafica') {
            await connection.query('DELETE FROM ordenes_trabajos WHERE orden_id=?', [req.params.id]);

            if (trabajos && trabajos.length > 0) {
                for (const t of trabajos) {
                    let nombreItem = t.nombreProducto || 'Trabajo';
                    let precioItem = t.precio || 0;
                    if (t.productoId) {
                        const [p] = await connection.query('SELECT nombre, precio FROM productos WHERE id=?', [t.productoId]);
                        if (p.length > 0) { nombreItem = p[0].nombre; }
                    }
                    const medidasJson = JSON.stringify(t.medidas || []);

                    await connection.query(
                        `INSERT INTO ordenes_trabajos (orden_id, producto_id, nombre_producto, detalle, ruta_archivo, precio, tipo_item, datos_json) VALUES (?, ?, ?, ?, ?, ?, 'trabajo', ?)`,
                        [req.params.id, t.productoId || null, nombreItem, t.detalle, t.ruta || '', precioItem, medidasJson]
                    );
                }
            }
            if (adicionales && adicionales.length > 0) {
                for (const a of adicionales) {
                    await connection.query(
                        `INSERT INTO ordenes_trabajos (orden_id, producto_id, nombre_producto, detalle, precio, tipo_item) VALUES (?, ?, ?, ?, ?, 'extra')`,
                        [req.params.id, a.productoId || null, a.nombreProducto, `Cant: ${a.cantidad} - ${a.detalle || ''}`, a.precio, 'extra']
                    );
                }
            }
        }

        await connection.commit();
        res.json({ msg: 'Ok' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});


app.put('/ordenes/:id/estado', async (req, res) => {
    try {
        const { estado, usuario_estado } = req.body;
        await db.query('UPDATE ordenes SET estado=?, usuario_estado=? WHERE id=?', [estado, usuario_estado, req.params.id]);
        res.json({ msg: 'Ok' });
    } catch (e) { res.status(500).json(e); }
});
app.delete('/ordenes/:id', async (req, res) => { try { await db.query('DELETE FROM ordenes WHERE id=?', [req.params.id]); res.json({ msg: 'Ok' }); } catch (e) { res.status(500).json(e) } });


// CLIENTES
app.get('/clientes', async (req, res) => { try { const [r] = await db.query('SELECT * FROM clientes ORDER BY id DESC'); res.json(r); } catch (e) { res.status(500).json(e) } });
app.post('/clientes', async (req, res) => {
    try {
        const { nombre, tipo_doc, numero_doc, condicion_iva, email, celular, direccion, localidad, provincia, cp, usuario } = req.body;
        await db.query(
            `INSERT INTO clientes (nombre, apellido, tipo_doc, cuit, condicion_iva, email, celular, direccion, localidad, provincia, cp, usuario) VALUES (?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [nombre, tipo_doc, numero_doc, condicion_iva, email, celular, direccion, localidad, provincia, cp, usuario || 'Sistema']
        );
        res.json({ message: 'Ok' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});
app.put('/clientes/:id', async (req, res) => { try { await db.query('UPDATE clientes SET ? WHERE id=?', [req.body, req.params.id]); res.json({ msg: 'Ok' }); } catch (e) { res.status(500).json(e) } });
app.delete('/clientes/:id', async (req, res) => { try { await db.query('DELETE FROM clientes WHERE id=?', [req.params.id]); res.json({ msg: 'Ok' }); } catch (e) { res.status(500).json(e) } });

//  PRODUCTOS 
app.get('/productos', async (req, res) => { try { const [r] = await db.query('SELECT * FROM productos ORDER BY categoria, nombre'); res.json(r); } catch (e) { res.status(500).json(e) } });

app.post('/productos', async (req, res) => {
    try {
        let { codigo, nombre, categoria, precio, costo, stock_actual, stock_minimo, es_servicio, marca, modelo, es_insumo, descripcion, unidad, tamano_area, max_lineas, ancho_fijo, alicuota_iva, usuario } = req.body;

        if (!codigo || codigo.trim() === '') codigo = 'PROD-' + Date.now().toString().slice(-6);

        const servicio = es_servicio ? 1 : 0;
        const insumo = es_insumo ? 1 : 0;
        const precioFinal = (precio === '' || precio === undefined) ? 0 : parseFloat(precio);
        const costoFinal = (costo === '' || costo === undefined) ? 0 : parseFloat(costo);
        const stockActualFinal = (stock_actual === '' || stock_actual === undefined) ? 0 : parseInt(stock_actual);
        const stockMinimoFinal = (stock_minimo === '' || stock_minimo === undefined) ? 0 : parseInt(stock_minimo);
        const maxLineasFinal = (max_lineas === '' || max_lineas === undefined) ? 0 : parseInt(max_lineas);
        const anchoFijoFinal = (ancho_fijo === '' || ancho_fijo === undefined) ? 0 : parseFloat(ancho_fijo);
        const alicuotaIvaFinal = (alicuota_iva === '' || alicuota_iva === undefined) ? 21.00 : parseFloat(alicuota_iva);

        await db.query(
            `INSERT INTO productos (
                codigo, nombre, categoria, precio, costo, stock_actual, stock_minimo, 
                es_servicio, marca, modelo, es_insumo, descripcion, unidad, 
                tamano_area, max_lineas, ancho_fijo, alicuota_iva, usuario
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                codigo, nombre, categoria || 'General', precioFinal, costoFinal, stockActualFinal, stockMinimoFinal,
                servicio, marca, modelo, insumo, descripcion, unidad,
                tamano_area, maxLineasFinal, anchoFijoFinal, alicuotaIvaFinal, usuario || 'Sistema'
            ]
        );
        res.json({ msg: 'Ok' });
    } catch (e) {
        console.error("❌ Error al crear producto:", e);
        res.status(500).json({ error: e.message, sqlMessage: e.sqlMessage });
    }
});

app.put('/productos/:id', async (req, res) => {
    try {
        const { nombre, categoria, precio, costo, stock_actual, stock_minimo, es_servicio, marca, modelo, es_insumo, descripcion, unidad, tamano_area, max_lineas, ancho_fijo, alicuota_iva, usuario } = req.body;

        const servicio = es_servicio ? 1 : 0;
        const insumo = es_insumo ? 1 : 0;
        const precioFinal = (precio === '' || precio === undefined) ? 0 : parseFloat(precio);
        const costoFinal = (costo === '' || costo === undefined) ? 0 : parseFloat(costo);
        const stockActualFinal = (stock_actual === '' || stock_actual === undefined) ? 0 : parseInt(stock_actual);
        const stockMinimoFinal = (stock_minimo === '' || stock_minimo === undefined) ? 0 : parseInt(stock_minimo);
        const maxLineasFinal = (max_lineas === '' || max_lineas === undefined) ? 0 : parseInt(max_lineas);
        const anchoFijoFinal = (ancho_fijo === '' || ancho_fijo === undefined) ? 0 : parseFloat(ancho_fijo);
        const alicuotaIvaFinal = (alicuota_iva === '' || alicuota_iva === undefined) ? 21.00 : parseFloat(alicuota_iva);

        await db.query(
            `UPDATE productos SET 
                nombre=?, categoria=?, precio=?, costo=?, stock_actual=?, stock_minimo=?, 
                es_servicio=?, marca=?, modelo=?, es_insumo=?, descripcion=?, unidad=?, 
                tamano_area=?, max_lineas=?, ancho_fijo=?, alicuota_iva=?, usuario=? 
            WHERE id=?`,
            [
                nombre, categoria, precioFinal, costoFinal, stockActualFinal, stockMinimoFinal,
                servicio, marca, modelo, insumo, descripcion, unidad,
                tamano_area, maxLineasFinal, anchoFijoFinal, alicuotaIvaFinal, usuario || 'Sistema', req.params.id
            ]
        );
        res.json({ msg: 'Ok' });
    } catch (e) {
        console.error("❌ Error al editar producto:", e);
        res.status(500).json({ error: e.message, sqlMessage: e.sqlMessage });
    }
});


app.delete('/productos/:id', async (req, res) => { try { await db.query('DELETE FROM productos WHERE id = ?', [req.params.id]); res.json({ msg: 'Ok' }); } catch (e) { res.status(500).json(e) } });
// --- CATEGORÍAS ---
app.get('/categorias', async (req, res) => { try { const [r] = await db.query('SELECT * FROM categorias'); res.json(r); } catch (e) { res.status(500).json(e); } });
app.post('/categorias', async (req, res) => { try { await db.query('INSERT INTO categorias (nombre) VALUES (?)', [req.body.nombre]); res.json({ msg: 'Ok' }); } catch (e) { res.status(500).json(e); } });
app.delete('/categorias/:id', async (req, res) => { try { await db.query('DELETE FROM categorias WHERE id=?', [req.params.id]); res.json({ msg: 'Ok' }); } catch (e) { res.status(500).json(e); } });


app.post('/cobrar-deuda', async (req, res) => {
    try {
        const { factura_id, monto_cobrado, caja_id, metodo_pago, usuario } = req.body;
        const [f] = await db.query('SELECT * FROM facturas WHERE id=?', [factura_id]);

        await db.query(`INSERT INTO movimientos_caja (caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, fecha, usuario) VALUES (?, 'INGRESO', ?, ?, ?, ?, NOW(), ?)`,
            [caja_id, monto_cobrado, `Cobro Fac #${f[0].nro_comprobante}`, metodo_pago, `ID: ${f[0].cliente_id}`, usuario || 'Sistema']);

        await db.query(`UPDATE cajas SET saldo = saldo + ? WHERE id = ?`, [monto_cobrado, caja_id]);
        await db.query(`UPDATE facturas SET saldo = saldo - ? WHERE id = ?`, [monto_cobrado, factura_id]);
        res.json({ message: 'Ok' });
    } catch (e) { res.status(500).json(e); }
});

app.post('/ajuste-deuda', async (req, res) => { try { await db.query('UPDATE facturas SET saldo=0 WHERE id=?', [req.body.factura_id]); res.json({ msg: 'Ok' }); } catch (e) { res.status(500).json(e) } });

app.get('/historial', async (req, res) => {
    try {
        const esPresupuesto = req.query.tipo === 'presupuesto' ? 1 : 0;
        const [r] = await db.query(`SELECT f.*, c.nombre as cliente_nombre, c.apellido as cliente_apellido FROM facturas f LEFT JOIN clientes c ON f.cliente_id=c.id WHERE f.es_presupuesto=? ORDER BY f.fecha_emision DESC`, [esPresupuesto]);
        res.json(r);
    } catch (e) { res.status(500).json(e) }
});

app.get('/ventas/:id/detalle', async (req, res) => { try { const [r] = await db.query('SELECT * FROM detalle_facturas WHERE factura_id=?', [req.params.id]); res.json(r); } catch (e) { res.status(500).json(e) } });

app.post('/abrir-ubicacion', (req, res) => {
    const { ruta } = req.body;
    if (!ruta) return res.status(400).send("Falta ruta");
    const folderPath = path.join(BASE_DOCS, path.dirname(ruta));
    exec(`start "" "${folderPath}"`);
    res.send("OK");
});

// ==========================================
//    SISTEMA DE USUARIOS Y AUTENTICACIÓN
// ==========================================

// Login - Verificar credenciales
app.post('/auth/login', async (req, res) => {
    try {
        const { nombre, password } = req.body;
        const [usuarios] = await db.query('SELECT * FROM usuarios WHERE nombre = ? AND password = ?', [nombre, password]);

        if (usuarios.length === 0) {
            return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
        }

        const usuario = usuarios[0];

        await db.query('UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = ?', [usuario.id]);

        delete usuario.password;

        res.json(usuario);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Registro de nuevo usuario
app.post('/auth/registro', async (req, res) => {
    try {
        const { nombre, password, passwordMaestra } = req.body;

        const [existe] = await db.query('SELECT id FROM usuarios WHERE nombre = ?', [nombre]);
        if (existe.length > 0) {
            return res.status(400).json({ error: 'El nombre de usuario ya existe' });
        }

        const [config] = await db.query('SELECT password_registro_admin FROM configuracion WHERE id = 1');
        const passwordMaestraConfig = config[0]?.password_registro_admin || 'admin2026';

        const rol = (passwordMaestra && passwordMaestra === passwordMaestraConfig) ? 'administrador' : 'empleado';

        await db.query('INSERT INTO usuarios (nombre, password, rol, fecha_creacion) VALUES (?, ?, ?, NOW())',
            [nombre, password, rol]);

        res.json({
            message: 'Usuario registrado exitosamente',
            rol: rol
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Listar usuarios
app.get('/usuarios', async (req, res) => {
    try {
        const [usuarios] = await db.query('SELECT id, nombre, rol, fecha_creacion, ultimo_acceso FROM usuarios ORDER BY id');
        res.json(usuarios);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Crear usuario 
app.post('/usuarios', async (req, res) => {
    try {
        const { nombre, password, rol } = req.body;

        const [existe] = await db.query('SELECT id FROM usuarios WHERE nombre = ?', [nombre]);
        if (existe.length > 0) {
            return res.status(400).json({ error: 'El usuario ya existe' });
        }

        await db.query('INSERT INTO usuarios (nombre, password, rol, fecha_creacion) VALUES (?, ?, ?, NOW())',
            [nombre, password || '1234', rol || 'empleado']);

        res.json({ message: 'Usuario creado' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Actualizar usuario
app.put('/usuarios/:id', async (req, res) => {
    try {
        const { password, rol } = req.body;

        console.log('Actualizando usuario ID:', req.params.id);
        console.log('Datos recibidos:', { password: password ? '***' : undefined, rol });

        const updates = [];
        const values = [];

        if (password) {
            updates.push('password = ?');
            values.push(password);
        }

        if (rol) {
            updates.push('rol = ?');
            values.push(rol);
        }

        if (updates.length === 0) {
            return res.status(400).json({ error: 'Debes enviar al menos un campo para actualizar' });
        }

        values.push(req.params.id);

        const query = `UPDATE usuarios SET ${updates.join(', ')} WHERE id = ?`;
        console.log('Query a ejecutar:', query);
        console.log('Valores:', values.map((v, i) => i === 0 && password ? '***' : v));

        await db.query(query, values);

        res.json({ message: 'Usuario actualizado' });
    } catch (e) {
        console.error('Error al actualizar usuario:', e);
        res.status(500).json({ error: e.message });
    }
});

// Eliminar usuario 
app.delete('/usuarios/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        const [userCheck] = await db.query('SELECT * FROM usuarios WHERE id = ?', [id]);
        if (userCheck.length === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        await db.query('UPDATE movimientos_cuentas_personales SET usuario_id = NULL WHERE usuario_id = ?', [id]);
        await db.query('UPDATE cuentas_personales SET usuario_id = NULL WHERE usuario_id = ?', [id]);

        await db.query('DELETE FROM usuarios WHERE id = ?', [id]);
        res.json({ message: 'Usuario eliminado' });
    } catch (e) {
        console.error('Error al eliminar usuario:', e);
        res.status(500).json({ error: e.message });
    }
});

// --- CONFIGURACIÓN ---
app.get('/configuracion', async (req, res) => { try { const [rows] = await db.query('SELECT * FROM configuracion WHERE id = 1'); res.json(rows[0]); } catch (e) { res.status(500).json(e); } });
app.put('/configuracion', async (req, res) => {
    try {
        // Si se está actualizando el token de Mercado Pago, reinicializar el SDK
        if (req.body.mp_access_token !== undefined) {
            const tokenAnterior = currentMpToken;
            const tokenNuevo = req.body.mp_access_token;

            // Solo reinicializar si el token cambió
            if (tokenAnterior !== tokenNuevo) {
                const inicializado = inicializarMercadoPago(tokenNuevo);

                if (tokenNuevo && !inicializado) {
                    return res.status(400).json({
                        error: 'Token de Mercado Pago inválido. No se pudo inicializar el SDK.'
                    });
                }

                // Limpiar cache de user ID al cambiar token
                cachedMpUserId = null;

                console.log('✅ Token de Mercado Pago actualizado en configuración');
            }
        }

        await db.query(`UPDATE configuracion SET ? WHERE id=1`, [req.body]);
        res.json({ msg: 'Ok' });
    } catch (e) {
        console.error('Error actualizando configuración:', e);
        res.status(500).json(e);
    }
});


//    RUTAS DE CUENTAS CORRIENTES 

//  DETALLE DE UN CLIENTE 
app.get('/cuentas-personales/cliente/:id', async (req, res) => {
    try {
        const cliId = req.params.id;

        const [cuentas] = await db.query('SELECT *, "CUENTA" as tipo_origen FROM cuentas_personales WHERE cliente_id = ? ORDER BY id DESC', [cliId]);

        const [facturas] = await db.query('SELECT * FROM facturas WHERE cliente_id = ? AND saldo > 0.5', [cliId]);

        const facturasMapeadas = facturas.map(f => ({
            id: f.id,
            tipo_origen: 'FACTURA',
            nombre_cuenta: `Factura #${f.nro_comprobante}`,
            descripcion: 'Venta Directa',
            monto_inicial: f.importe_total,
            saldo_actual: f.saldo,
            estado: f.saldo < f.importe_total ? 'PARCIAL' : 'ABIERTO',
            fecha_vencimiento: null,
            fecha_creacion: f.fecha_emision
        }));

        res.json([...cuentas, ...facturasMapeadas]);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

// CREAR NUEVA CUENTA 
app.post('/cuentas-personales', async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const { cliente_id, usuario_id, nombre_cuenta, descripcion, fecha_vencimiento, observaciones, items } = req.body;

        let montoTotal = 0;
        if (items && items.length > 0) {
            items.forEach(i => { montoTotal += (parseFloat(i.precio) * parseInt(i.cantidad)); });
        }

        const [resCuenta] = await connection.query(
            `INSERT INTO cuentas_personales (cliente_id, usuario_id, nombre_cuenta, descripcion, fecha_vencimiento, observaciones, monto_inicial, saldo_actual, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ABIERTO')`,
            [cliente_id, usuario_id, nombre_cuenta, descripcion, fecha_vencimiento || null, observaciones, montoTotal, montoTotal]
        );

        const cuentaId = resCuenta.insertId;

        if (items && items.length > 0) {
            for (let item of items) {
                let senaPorTipo = 0;
                if (item.tipo === 'orden') {
                    const [ordenData] = await connection.query(
                        'SELECT sena FROM ordenes WHERE id = ?',
                        [item.id]
                    );
                    senaPorTipo = parseFloat(ordenData[0]?.sena || 0);
                    console.log(`✅ Extrayendo seña de Orden #${item.id}: $${senaPorTipo}`);

                    await connection.query(
                        'UPDATE ordenes SET saldo_pendiente = 0 WHERE id = ?',
                        [item.id]
                    );
                    console.log(`✅ Orden #${item.id} marcada como vinculada a CC (saldo_pendiente = 0)`);
                }

                try {
                    await connection.query(
                        `INSERT INTO items_cuenta 
                        (cuenta_id, tipo_item, referencia_id, descripcion, cantidad, precio_unitario, subtotal, sena_aplicada) 
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [cuentaId, item.tipo || 'manual', item.id || 0, item.nombre, item.cantidad, item.precio, (item.precio * item.cantidad), senaPorTipo]
                    );
                } catch (e) {
                    if (e.code === 'ER_BAD_FIELD_ERROR') {
                        console.log(`⚠️ Columna sena_aplicada no existe, insertando sin ella`);
                        await connection.query(
                            `INSERT INTO items_cuenta 
                            (cuenta_id, tipo_item, referencia_id, descripcion, cantidad, precio_unitario, subtotal) 
                            VALUES (?, ?, ?, ?, ?, ?, ?)`,
                            [cuentaId, item.tipo || 'manual', item.id || 0, item.nombre, item.cantidad, item.precio, (item.precio * item.cantidad)]
                        );
                    } else {
                        throw e;
                    }
                }
            }
        }

        await connection.commit();
        res.json({ message: 'Cuenta creada exitosamente' });

    } catch (e) {
        if (connection) await connection.rollback();
        console.error("Error al crear cuenta:", e);
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});


// ELIMINAR CUENTA (CORREGIDO: RESETEO TOTAL)
app.delete('/cuentas-personales/:id', async (req, res) => {
    let connection;
    try {
        const cuentaId = req.params.id;
        console.log(`🗑️ Eliminando cuenta ${cuentaId} y restaurando órdenes...`);

        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. Identificar órdenes
        const [items] = await connection.query('SELECT * FROM items_cuenta WHERE cuenta_id = ?', [cuentaId]);

        for (const item of items) {
            if (item.tipo_item === 'orden' && item.referencia_id) {
                // A) RESET SEÑA AND RECALCULATE SALDO
                // Al eliminar la cuenta corriente, debemos resetear la seña a 0
                // y establecer saldo_pendiente = monto_total (ya que no hay pagos)
                await connection.query(
                    `UPDATE ordenes 
                     SET sena = 0, 
                         saldo_pendiente = monto_total
                     WHERE id = ?`,
                    [item.referencia_id]
                );

                // B) RESTORE ORDER STATUS
                // Si la orden estaba "ENTREGADO", vuelve a "TERMINADO" (trabajo hecho, falta pago)
                // Si la orden estaba "SEÑADO", vuelve a "Pendiente" (sin pagos)
                await connection.query(
                    `UPDATE ordenes 
                     SET estado = CASE 
                         WHEN estado = 'ENTREGADO' THEN 'TERMINADO'
                         WHEN estado = 'SEÑADO' THEN 'Pendiente'
                         ELSE estado
                     END
                     WHERE id = ?`,
                    [item.referencia_id]
                );

                console.log(`✅ Orden #${item.referencia_id}: Seña eliminada, saldo restaurado a monto_total`);
            }
        }

        // 2. Borrar todo físicamente
        await connection.query('DELETE FROM items_cuenta WHERE cuenta_id = ?', [cuentaId]);
        await connection.query('DELETE FROM cuentas_personales_movimientos WHERE cuenta_id = ?', [cuentaId]);
        await connection.query('DELETE FROM cuentas_personales WHERE id = ?', [cuentaId]);

        await connection.commit();
        console.log('✅ Cuenta eliminada y órdenes restauradas.');
        res.json({ message: 'Cuenta eliminada y saldos restaurados.' });

    } catch (e) {
        if (connection) await connection.rollback();
        console.error(e);
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});

// Cambiar estado de cuenta
app.patch('/cuentas-personales/:id/estado', async (req, res) => {
    try {
        const { estado } = req.body;
        const validStates = ['ABIERTO', 'PARCIAL', 'CERRADO', 'ELIMINADO'];

        if (!validStates.includes(estado)) {
            return res.status(400).json({ error: 'Estado inválido' });
        }

        await db.query(
            'UPDATE cuentas_personales SET estado = ? WHERE id = ?',
            [estado, req.params.id]
        );

        res.json({ message: `Estado cambiado a ${estado}` });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

// MANEJO DE ÍTEMS EN CUENTA 

//  Obtener los ítems dentro de una cuenta corriente
app.get('/cuentas-personales/:id/items', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM items_cuenta WHERE cuenta_id = ?', [req.params.id]);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

//  Eliminar UN SOLO ítem y descontar su valor del saldo de la cuenta
app.delete('/cuentas-personales/item/:id', async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [items] = await connection.query('SELECT * FROM items_cuenta WHERE id = ?', [req.params.id]);
        if (items.length === 0) throw new Error('Ítem no encontrado');
        const item = items[0];

        await connection.query('DELETE FROM items_cuenta WHERE id = ?', [req.params.id]);

        await connection.query(
            'UPDATE cuentas_personales SET monto_inicial = monto_inicial - ?, saldo_actual = saldo_actual - ? WHERE id = ?',
            [item.subtotal, item.subtotal, item.cuenta_id]
        );

        await connection.commit();
        res.json({ message: 'Ítem eliminado y saldo actualizado' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});


//  OBTENER ÍTEMS DE UNA CUENTA 
app.get('/cuentas-personales/:id/items', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM items_cuenta WHERE cuenta_id = ?', [req.params.id]);
        res.json(rows);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

// ELIMINAR UN ÍTEM INDIVIDUAL 
app.delete('/cuentas-personales/item/:id', async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [items] = await connection.query('SELECT * FROM items_cuenta WHERE id = ?', [req.params.id]);
        if (items.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Ítem no encontrado' });
        }
        const item = items[0];

        await connection.query('DELETE FROM items_cuenta WHERE id = ?', [req.params.id]);

        await connection.query(
            'UPDATE cuentas_personales SET monto_inicial = monto_inicial - ?, saldo_actual = GREATEST(0, saldo_actual - ?) WHERE id = ?',
            [item.subtotal, item.subtotal, item.cuenta_id]
        );

        await connection.commit();
        res.json({ message: 'Ítem eliminado correctamente' });

    } catch (e) {
        if (connection) await connection.rollback();
        console.error(e);
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});

//  COBRAR / REGISTRAR PAGO 
app.post('/cuentas-personales/cobrar', async (req, res) => {
    let connection;
    try {
        const { tipo_origen, id_referencia, monto, caja_id, metodo_pago, usuario, cliente_nombre } = req.body;
        const montoPago = parseFloat(monto);

        connection = await db.getConnection();
        await connection.beginTransaction();

        if (tipo_origen === 'FACTURA') {
            await connection.query('UPDATE facturas SET saldo = saldo - ? WHERE id = ?', [montoPago, id_referencia]);
        } else {
            await connection.query('UPDATE cuentas_personales SET saldo_actual = saldo_actual - ? WHERE id = ?', [montoPago, id_referencia]);

            const [items] = await connection.query(
                'SELECT * FROM items_cuenta WHERE cuenta_id = ? AND tipo_item = "orden"',
                [id_referencia]
            );

            if (items.length > 0) {
                const ordenItem = items[0];
                const [ordenData] = await connection.query(
                    'SELECT sena FROM ordenes WHERE id = ?',
                    [ordenItem.referencia_id]
                );

                const senaNueva = parseFloat(ordenData[0]?.sena || 0) + montoPago;
                const [ordenMonto] = await connection.query(
                    'SELECT monto_total FROM ordenes WHERE id = ?',
                    [ordenItem.referencia_id]
                );
                const montoTotal = parseFloat(ordenMonto[0]?.monto_total || 0);
                const saldoPendiente = montoTotal - senaNueva;

                await connection.query(
                    'UPDATE ordenes SET sena = ?, saldo_pendiente = ? WHERE id = ?',
                    [senaNueva, saldoPendiente, ordenItem.referencia_id]
                );
                console.log(`✅ Orden #${ordenItem.referencia_id}: Seña actualizada a $${senaNueva}, Saldo pendiente: $${saldoPendiente}`);

                await connection.query(
                    'UPDATE items_cuenta SET sena_aplicada = ?, precio_unitario = ?, subtotal = ? WHERE id = ?',
                    [senaNueva, saldoPendiente, saldoPendiente, ordenItem.id]
                );
                console.log(`✅ items_cuenta: sena_aplicada=$${senaNueva}, saldo_pendiente=$${saldoPendiente}`);
            }

            await connection.query(
                `INSERT INTO cuentas_personales_movimientos (cuenta_id, tipo_movimiento, monto, descripcion, usuario_nombre, metodo_pago) 
                 VALUES (?, 'PAGO', ?, ?, ?, ?)`,
                [id_referencia, montoPago, `Pago registrado`, usuario, metodo_pago]
            );

            const [rows] = await connection.query('SELECT saldo_actual FROM cuentas_personales WHERE id = ?', [id_referencia]);
            const nuevoSaldo = rows[0].saldo_actual;
            let nuevoEstado = nuevoSaldo <= 0.1 ? 'CERRADO' : 'PARCIAL';
            await connection.query('UPDATE cuentas_personales SET estado = ? WHERE id = ?', [nuevoEstado, id_referencia]);
        }

        if (caja_id) {
            const desc = `Cobro ${tipo_origen === 'FACTURA' ? 'Factura' : 'Cta'} #${id_referencia}`;
            await connection.query(
                `INSERT INTO movimientos_caja (caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, fecha, usuario) VALUES (?, 'INGRESO', ?, ?, ?, ?, NOW(), ?)`,
                [caja_id, montoPago, desc, metodo_pago, cliente_nombre, usuario]
            );
            await connection.query('UPDATE cajas SET saldo = saldo + ? WHERE id = ?', [montoPago, caja_id]);
        }

        await connection.commit();
        res.json({ message: 'Cobro registrado y sincronizado correctamente' });

    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});

//  OBTENER HISTORIAL DE MOVIMIENTOS DE UNA CUENTA
app.get('/cuentas-personales/:id/movimientos', async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT m.* 
            FROM cuentas_personales_movimientos m
            WHERE m.cuenta_id = ? 
            ORDER BY m.id DESC
        `, [req.params.id]);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
});


// GET ÍTEMS
app.get('/cuentas-personales/:id/items', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM items_cuenta WHERE cuenta_id = ?', [req.params.id]);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

//  BORRAR ÍTEM + SEGURIDAD 
app.delete('/cuentas-personales/item/:id', async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [items] = await connection.query('SELECT * FROM items_cuenta WHERE id = ?', [req.params.id]);
        if (items.length === 0) throw new Error('Ítem no encontrado');
        const item = items[0];

        await connection.query('DELETE FROM items_cuenta WHERE id = ?', [req.params.id]);

        await connection.query(
            'UPDATE cuentas_personales SET monto_inicial = monto_inicial - ?, saldo_actual = GREATEST(0, saldo_actual - ?) WHERE id = ?',
            [item.subtotal, item.subtotal, item.cuenta_id]
        );

        const [rows] = await connection.query('SELECT saldo_actual FROM cuentas_personales WHERE id = ?', [item.cuenta_id]);
        const saldo = parseFloat(rows[0].saldo_actual);
        let estadoFinal = 'ABIERTO';

        if (saldo <= 0.1) {
            estadoFinal = 'CERRADO';
            await connection.query('UPDATE cuentas_personales SET estado = ? WHERE id = ?', ['CERRADO', item.cuenta_id]);
        }

        await connection.commit();
        res.json({ message: 'Ítem eliminado', nuevo_estado: estadoFinal });

    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});

// LISTA DE DEUDORES 
app.get('/cuentas-personales/clientes-con-deuda', async (req, res) => {
    try {
        const sql = `
            SELECT 
                c.id as cliente_id, c.nombre, c.apellido,
                (
                    (SELECT COUNT(*) FROM cuentas_personales cp WHERE cp.cliente_id = c.id AND cp.estado IN ('ABIERTO', 'PARCIAL')) +
                    (SELECT COUNT(*) FROM facturas f WHERE f.cliente_id = c.id AND f.saldo > 0.5)
                ) as cantidad_cuentas,
                (
                    COALESCE((SELECT SUM(saldo_actual) FROM cuentas_personales cp WHERE cp.cliente_id = c.id AND cp.estado IN ('ABIERTO', 'PARCIAL')), 0) +
                    COALESCE((SELECT SUM(saldo) FROM facturas f WHERE f.cliente_id = c.id), 0)
                ) as saldo_total
            FROM clientes c
            WHERE 
                (SELECT COUNT(*) FROM cuentas_personales cp WHERE cp.cliente_id = c.id AND cp.estado IN ('ABIERTO', 'PARCIAL')) > 0
                OR (SELECT COUNT(*) FROM facturas f WHERE f.cliente_id = c.id AND f.saldo > 0.5) > 0
            HAVING saldo_total > 0.5
        `;

        const [rows] = await db.query(sql);
        res.json(rows);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

// HISTÓRICO COMPLETO 
app.get('/cuentas-personales/clientes-todos', async (req, res) => {
    try {
        const sql = `
            SELECT 
                c.id as cliente_id, 
                c.nombre, 
                c.apellido,
                (
                    (SELECT COUNT(*) FROM cuentas_personales cp WHERE cp.cliente_id = c.id) +
                    (SELECT COUNT(*) FROM facturas f WHERE f.cliente_id = c.id)
                ) as cantidad_cuentas,
                (
                    COALESCE((SELECT SUM(saldo_actual) FROM cuentas_personales cp WHERE cp.cliente_id = c.id), 0) +
                    COALESCE((SELECT SUM(saldo) FROM facturas f WHERE f.cliente_id = c.id), 0)
                ) as saldo_total
            FROM clientes c
            WHERE EXISTS (SELECT 1 FROM cuentas_personales cp WHERE cp.cliente_id = c.id)
               OR EXISTS (SELECT 1 FROM facturas f WHERE f.cliente_id = c.id)
            ORDER BY c.nombre, c.apellido
        `;

        const [rows] = await db.query(sql);
        res.json(rows);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

// OBTENER UNA CUENTA ESPECÍFICA POR ID 
app.get('/cuentas-personales/:id', async (req, res) => {
    try {
        const [cuenta] = await db.query('SELECT * FROM cuentas_personales WHERE id = ?', [req.params.id]);
        if (cuenta.length > 0) {
            res.json(cuenta[0]);
        } else {
            res.status(404).json({ error: 'Cuenta no encontrada' });
        }
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});



app.put('/ordenes/:id/sena', async (req, res) => {
    let connection;
    try {
        const { sena, usuario, caja_id, metodo_pago } = req.body;
        const ordenId = req.params.id;
        const senaNueva = parseFloat(sena || 0);

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [ordenData] = await connection.query(
            'SELECT sena, monto_total, cliente_nombre FROM ordenes WHERE id = ?',
            [ordenId]
        );
        if (!ordenData.length) throw new Error('Orden no encontrada');

        const montoTotal = parseFloat(ordenData[0].monto_total || 0);
        const senaAnterior = parseFloat(ordenData[0].sena || 0);
        const clienteNombre = ordenData[0].cliente_nombre;

        if (senaNueva > montoTotal) {
            throw new Error(`Seña no puede ser mayor al monto total de la orden ($${montoTotal})`);
        }

        const montoPago = senaNueva - senaAnterior;

        // Actualizar orden con nueva seña
        await connection.query(
            'UPDATE ordenes SET sena = ?, saldo_pendiente = ? WHERE id = ?',
            [senaNueva, montoTotal - senaNueva, ordenId]
        );

        // Si hay pago y se especificó caja, registrarlo
        if (montoPago > 0 && caja_id) {
            await connection.query(
                'INSERT INTO movimientos_caja (caja_id, tipo, monto, descripcion, metodo_pago, cliente_nombre, fecha, usuario) VALUES (?, "INGRESO", ?, ?, ?, ?, NOW(), ?)',
                [caja_id, montoPago, `Pago Orden #${ordenId}`, metodo_pago || 'Efectivo', clienteNombre, usuario || 'Sistema']
            );
            await connection.query('UPDATE cajas SET saldo = saldo + ? WHERE id = ?', [montoPago, caja_id]);
        }

        // Actualizar items_cuenta si existen
        try {
            await connection.query(
                `UPDATE items_cuenta 
                 SET sena_aplicada = ?, precio_unitario = ?, subtotal = ?
                 WHERE tipo_item = 'orden' AND referencia_id = ?`,
                [senaNueva, montoTotal - senaNueva, montoTotal - senaNueva, ordenId]
            );
            console.log(`✅ items_cuenta: Actualizado - seña=$${senaNueva}, saldo=$${montoTotal - senaNueva}`);
        } catch (e) {
            if (e.code !== 'ER_BAD_FIELD_ERROR') throw e;
        }

        // Actualizar cuentas personales afectadas
        const [cuentasAfectadas] = await connection.query(
            `SELECT DISTINCT cuenta_id FROM items_cuenta 
             WHERE tipo_item = 'orden' AND referencia_id = ?`,
            [ordenId]
        );

        for (const row of cuentasAfectadas) {
            const [sumaSubtotales] = await connection.query(
                `SELECT COALESCE(SUM(subtotal), 0) as total_saldo 
                 FROM items_cuenta 
                 WHERE cuenta_id = ?`,
                [row.cuenta_id]
            );

            const nuevoSaldoActual = parseFloat(sumaSubtotales[0]?.total_saldo || 0);

            let nuevoEstado = 'ABIERTO';
            if (nuevoSaldoActual <= 0.01) {
                nuevoEstado = 'CERRADO';
            } else if (nuevoSaldoActual < montoTotal) {
                nuevoEstado = 'PARCIAL';
            }

            await connection.query(
                `UPDATE cuentas_personales 
                 SET saldo_actual = ?, estado = ? 
                 WHERE id = ?`,
                [nuevoSaldoActual, nuevoEstado, row.cuenta_id]
            );

            await connection.query(
                `INSERT INTO cuentas_personales_movimientos (cuenta_id, tipo_movimiento, monto, descripcion, usuario_nombre) 
                 VALUES (?, 'SEÑA_ORDEN', ?, ?, ?)`,
                [row.cuenta_id, senaNueva, `Actualización de seña en Orden #${ordenId}: ${senaAnterior} → ${senaNueva}`, usuario || 'Sistema']
            );

            console.log(`✅ Cuenta #${row.cuenta_id}: Saldo=$${nuevoSaldoActual}, Estado=${nuevoEstado}`);
        }

        await connection.commit();
        res.json({
            message: 'Seña actualizada correctamente',
            saldo_pendiente: montoTotal - senaNueva,
            pagado: montoPago > 0 && caja_id
        });

    } catch (e) {
        if (connection) await connection.rollback();
        console.error('❌ Error sincronización seña:', e);
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
});

// --- LIMPIEZA MANUAL DE GOOGLE DRIVE ---
app.post('/drive/limpiar-manual', async (req, res) => {
    try {
        const { fechaLimite } = req.body;

        if (!fechaLimite) {
            return res.status(400).json({ error: 'Fecha límite requerida' });
        }

        console.log(`🧹 Iniciando limpieza manual de Drive hasta: ${fechaLimite}`);

        const [archivos] = await db.query(`
            SELECT id, drive_file_id, nro_comprobante, es_presupuesto, fecha_subida_drive
            FROM facturas 
            WHERE drive_file_id IS NOT NULL 
              AND fecha_subida_drive IS NOT NULL
              AND DATE(fecha_subida_drive) <= ?
            ORDER BY fecha_subida_drive ASC
        `, [fechaLimite]);

        if (archivos.length === 0) {
            return res.json({
                message: 'No se encontraron archivos para eliminar',
                eliminados: 0,
                detalles: []
            });
        }

        let eliminados = 0;
        const detalles = [];

        for (const archivo of archivos) {
            try {
                const exito = await googleDrive.eliminarArchivo(archivo.drive_file_id);

                if (exito) {
                    await db.query(
                        'UPDATE facturas SET drive_link = NULL, drive_file_id = NULL WHERE id = ?',
                        [archivo.id]
                    );
                    eliminados++;
                    detalles.push({
                        numero: archivo.nro_comprobante,
                        tipo: archivo.es_presupuesto ? 'Presupuesto' : 'Factura',
                        fecha: archivo.fecha_subida_drive
                    });
                }
            } catch (error) {
                console.error(`Error eliminando archivo ${archivo.nro_comprobante}:`, error.message);
            }
        }

        console.log(`✅ Limpieza manual completada: ${eliminados} archivos eliminados de Drive`);

        res.json({
            message: `${eliminados} archivo(s) eliminado(s) de Google Drive`,
            eliminados,
            total: archivos.length,
            detalles
        });

    } catch (error) {
        console.error('❌ Error en limpieza manual:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- ENDPOINTS PARA REAUTORIZACIÓN DE GOOGLE DRIVE ---

// Obtener URL de autorización para vincular otra cuenta
app.get('/drive/reautorizar', (req, res) => {
    try {
        const authUrl = googleDrive.obtenerUrlAutenticacion();
        res.json({
            authUrl,
            mensaje: 'Abre esta URL en tu navegador para autorizar la nueva cuenta de Google'
        });
    } catch (error) {
        console.error('❌ Error generando URL de autorización:', error);
        res.status(500).json({
            error: 'No se pudo generar la URL de autorización. Verifica que google-credentials.json exista.'
        });
    }
});

// Guardar el token de la nueva cuenta autorizada
app.post('/drive/guardar-token', async (req, res) => {
    try {
        const { code } = req.body;

        if (!code) {
            return res.status(400).json({ error: 'Código de autorización requerido' });
        }

        await googleDrive.guardarToken(code);

        // Reinicializar Drive con el nuevo token
        const inicializado = await googleDrive.inicializarDrive();

        if (inicializado) {
            res.json({
                message: 'Nueva cuenta de Google Drive vinculada exitosamente',
                success: true
            });
        } else {
            res.status(500).json({
                error: 'Token guardado pero hubo un problema al inicializar Drive. Reinicia el servidor.'
            });
        }
    } catch (error) {
        console.error('❌ Error guardando token de Google:', error);
        res.status(500).json({
            error: error.message || 'No se pudo guardar el token de autorización'
        });
    }
});


db.getConnection()
    .then(() => {
        console.log('✅ Conectado a la Base de Datos.');

        validarCertificados();

        app.listen(PORT, () => {
            console.log(`🚀 Servidor backend escuchando en http://localhost:${PORT}`);
            console.log(`📋 Modo AFIP: ${afipConfig.MODO}`);
        });

        const ejecutarLimpiezaDrive = async () => {
            try {
                const [config] = await db.query('SELECT drive_retencion_facturas, drive_retencion_presupuestos FROM configuracion LIMIT 1');
                if (config.length > 0) {
                    const { drive_retencion_facturas, drive_retencion_presupuestos } = config[0];
                    await googleDrive.limpiarArchivosVencidos(db, drive_retencion_facturas, drive_retencion_presupuestos);
                }
            } catch (error) {
                console.error('❌ Error en limpieza automática Drive:', error.message);
            }
        };

        setTimeout(ejecutarLimpiezaDrive, 30000);

        setInterval(ejecutarLimpiezaDrive, 24 * 60 * 60 * 1000);
    })
    .catch(err => {
        console.error('❌ Error al conectar a la Base de Datos:', err);
        console.error('Asegúrate de que MySQL esté corriendo y los datos de conexión sean correctos.');
        process.exit(1);
    });