// wsfe.js (CORREGIDO PARA PRODUCCIÓN)
const soap = require('soap');
const config = require('../afipConfig'); // Importamos config

async function crearClienteWSFE() {
    // USA LA URL DE LA CONFIGURACIÓN
    return soap.createClientAsync(config.WSDL.WSFE);
}

async function FECompUltimoAutorizado({ token, sign, cuit, ptoVta, cbteTipo }) {
    const client = await crearClienteWSFE();
    const [result] = await client.FECompUltimoAutorizadoAsync({
        Auth: { Token: token, Sign: sign, Cuit: Number(cuit) },
        PtoVta: Number(ptoVta),
        CbteTipo: Number(cbteTipo)
    });
    return result.FECompUltimoAutorizadoResult;
}

async function FECAESolicitar({
    token, sign, cuit, ptoVta, cbteTipo, cbteDesde, cbteHasta, docTipo, docNro,
    impTotal, impNeto, impIVA, concepto = 1, fechaCbte, condicionIvaReceptor, ivaArray = []
}) {
    const client = await crearClienteWSFE();
    
    // Convertir array de IVA a formato SOAP
    const alicIva = ivaArray.map(a => ({
        Id: Number(a.Id),
        BaseImp: Number(a.BaseImp),
        Importe: Number(a.Importe)
    }));

    const payload = {
        Auth: { Token: token, Sign: sign, Cuit: Number(cuit) },
        FeCAEReq: {
            FeCabReq: {
                CantReg: 1,
                PtoVta: Number(ptoVta),
                CbteTipo: Number(cbteTipo)
            },
            FeDetReq: {
                FECAEDetRequest: [{
                    Concepto: Number(concepto),
                    DocTipo: Number(docTipo),
                    DocNro: Number(docNro),
                    CbteDesde: Number(cbteDesde),
                    CbteHasta: Number(cbteHasta),
                    CbteFch: fechaCbte,
                    ImpTotal: Number(impTotal),
                    ImpTotConc: 0,
                    ImpNeto: Number(impNeto),
                    ImpOpEx: 0,
                    ImpIVA: Number(impIVA),
                    ImpTrib: 0,
                    CondicionIVAReceptorId: Number(condicionIvaReceptor),
                    MonId: 'PES',
                    MonCotiz: 1,
                    Iva: { AlicIva: alicIva }
                }]
            }
        }
    };

    const [result] = await client.FECAESolicitarAsync(payload);
    return result.FECAESolicitarResult;
}

module.exports = { FECompUltimoAutorizado, FECAESolicitar };