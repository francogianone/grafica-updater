import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { HashRouter as Router, Routes, Route, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
    FaHome, FaUsers, FaFileInvoiceDollar, FaClipboardList, FaBoxOpen, FaCashRegister,
    FaPlus, FaEdit, FaTrash, FaSearch, FaBox, FaShoppingCart, FaTimes, FaFolderOpen,
    FaFilePdf, FaExclamationTriangle, FaCheckCircle, FaWallet, FaHandHoldingUsd,
    FaLock, FaLockOpen, FaMagic, FaEnvelope, FaBan, FaEye, FaList, FaCog, FaBars,
    FaStamp, FaPenNib, FaPrint, FaHistory, FaWhatsapp, FaCreditCard, FaUndo, FaDollarSign
} from 'react-icons/fa';
import './App.css';
import Swal from 'sweetalert2';

// Configuración axios timeout global (30s, matching backend)
axios.defaults.timeout = 30000;


// ==========================================
//       UTILIDADES WHATSAPP
// ==========================================
const WhatsAppUtils = {
    formatearNumero: (numero) => {
        if (!numero) return null;
        let limpio = numero.replace(/\D/g, '');
        if (!limpio.startsWith('54') && limpio.length === 10) {
            limpio = '54' + limpio;
        }
        if (limpio.startsWith('549')) {
            limpio = '54' + limpio.substring(3);
        }
        return limpio;
    },

    abrirChat: (numero, mensaje = '') => {
        const numeroFormateado = WhatsAppUtils.formatearNumero(numero);
        if (!numeroFormateado) {
            Swal.fire('Error', 'Número de teléfono no válido', 'error');
            return;
        }
        const mensajeCodificado = encodeURIComponent(mensaje);
        const url = `https://web.whatsapp.com/send?phone=${numeroFormateado}${mensaje ? `&text=${mensajeCodificado}` : ''}`;

        if (window.electronAPI && window.electronAPI.abrirWhatsApp) {
            window.electronAPI.abrirWhatsApp(url);
        } else {
            window.open(url, '_blank');
        }
    },

    generarMensaje: (plantilla, variables = {}) => {
        if (!plantilla) return '';
        let mensaje = plantilla;

        Object.keys(variables).forEach(key => {
            const regex = new RegExp(`\\{${key}\\}`, 'g');
            mensaje = mensaje.replace(regex, variables[key] || '');
        });

        return mensaje;
    },

    mensajes: {
        ordenTerminada: (clienteNombre, trabajoTitulo, fechaEntrega, config = {}) => {
            const plantilla = config.whatsapp_orden_terminada ||
                '¡Hola {cliente}! 👋\n\nTe informamos que tu trabajo *{trabajo}* ya está terminado. ✅\n\nFecha de entrega: {fecha}\n\nPuedes pasar a retirarlo cuando gustes. ¡Te esperamos! 😊';
            return WhatsAppUtils.generarMensaje(plantilla, {
                cliente: clienteNombre,
                trabajo: trabajoTitulo,
                fecha: fechaEntrega
            });
        },

        facturaEnviada: (clienteNombre, numeroFactura, total, config = {}, driveLink = null, fecha = null) => {
            // CORRECCIÓN: Asegurar que total tenga formato numérico
            const totalFormateado = total ? parseFloat(total).toFixed(2) : '0.00';

            const plantilla = config.whatsapp_factura_enviada ||
                'Hola {cliente}! 👋\n\nLa factura de tu compra está lista.\n\n💰 Total: ${total}\n📄 Fecha: {fecha}\n\n🔗 Ver/Descargar factura:\n{link}\n\nGracias por tu compra! 🙌';

            return WhatsAppUtils.generarMensaje(plantilla, {
                cliente: clienteNombre,
                numero: numeroFactura,
                total: totalFormateado, // Usamos el valor formateado
                link: driveLink || '(PDF en proceso de subida)',
                fecha: fecha || new Date().toLocaleDateString('es-AR')
            });
        },

        presupuestoEnviado: (clienteNombre, numeroPresupuesto, total, config = {}, driveLink = null, fecha = null) => {
            // CORRECCIÓN: Asegurar que total tenga formato numérico
            const totalFormateado = total ? parseFloat(total).toFixed(2) : '0.00';

            const plantilla = config.whatsapp_presupuesto_enviado ||
                'Hola {cliente}! 👋\n\nTu presupuesto está listo.\n\n💰 Total: ${total}\n📄 Fecha: {fecha}\n\n🔗 Ver/Descargar presupuesto:\n{link}\n\n⚠️ Recordá que tiene una validez de 7 días, luego de eso, se elimina el link de descarga.\n\n¡Esperamos tu respuesta! 😊';

            return WhatsAppUtils.generarMensaje(plantilla, {
                cliente: clienteNombre,
                numero: numeroPresupuesto,
                total: totalFormateado, // Usamos el valor formateado
                link: driveLink || '(PDF en proceso de subida)',
                fecha: fecha || new Date().toLocaleDateString('es-AR')
            });
        },

        consultaOrden: (clienteNombre, trabajoTitulo, config = {}) => {
            const plantilla = config.whatsapp_consulta_orden ||
                'Hola {cliente}! 👋\n\nConsulta sobre tu orden:\n*{trabajo}*\n\n';
            return WhatsAppUtils.generarMensaje(plantilla, {
                cliente: clienteNombre,
                trabajo: trabajoTitulo
            });
        },

        recordatorioEntrega: (clienteNombre, trabajoTitulo, fechaEntrega, config = {}) => {
            const plantilla = config.whatsapp_recordatorio_entrega ||
                'Hola {cliente}! 👋\n\nTe recordamos que tu trabajo *{trabajo}* está listo para retirar.\n\nFecha de entrega: {fecha}\n\n¡Te esperamos! 😊';
            return WhatsAppUtils.generarMensaje(plantilla, {
                cliente: clienteNombre,
                trabajo: trabajoTitulo,
                fecha: fechaEntrega
            });
        }
    }
};


// --- FUNCIÓN AUXILIAR PARA FECHAS (MEJORADA) ---
const formatDate = (dateString) => {
    if (!dateString) return '-';
    const [anio, mes, dia] = dateString.substring(0, 10).split('-');
    return `${dia}/${mes}/${anio}`;
};

// Formatear número de comprobante
const formatNumeroComprobante = (nro) => {
    if (!nro) return '-';
    return nro.toString().padStart(8, '0');
};


const API_URL = window.APP_CONFIG ? window.APP_CONFIG.API_URL : "http://localhost:3001";
const SHOP_EMAIL = 'frangianone@gmail.com';

const formatNombre = (c) => {
    if (!c) return 'Desconocido';
    return `${c.nombre || ''} ${c.apellido || ''}`.trim() || 'Sin Nombre';
};


// ---  IVA PARA AFIP ---
const CONDICIONES_IVA = {
    '5': 'Consumidor Final',
    '1': 'Responsable Inscripto',
    '4': 'Monotributo',
    '3': 'Exento',
    '6': 'Responsable No Inscripto',
    '9': 'Monotributista Social',
    '10': 'IVA No Alcanzado',
    '13': 'Proveedor del Exterior'
};

const getCondicionIvaTexto = (codigo) => {
    return CONDICIONES_IVA[codigo] || 'Desconocido';
};







// COMPONENTE CAJA
const Caja = ({ usuario }) => {
    const navigate = useNavigate();
    const [cajas, setCajas] = useState([]);
    const [movimientos, setMovimientos] = useState([]);
    const [cajaActiva, setCajaActiva] = useState(null);
    const [infoSesion, setInfoSesion] = useState(null);

    const [clientes, setClientes] = useState([]);
    const [productos, setProductos] = useState([]);

    const [modalMov, setModalMov] = useState(false);
    const [modalApertura, setModalApertura] = useState(false);
    const [modalCierre, setModalCierre] = useState(false);

    const [saldoInicialInput, setSaldoInicialInput] = useState("");
    const [saldoFinalRealInput, setSaldoFinalRealInput] = useState("");
    const [enviarCopia, setEnviarCopia] = useState(false);
    const [emailCopia, setEmailCopia] = useState("");

    const [formMov, setFormMov] = useState({
        tipo: 'INGRESO', monto: '', descripcion: '', metodo: 'Efectivo',
        clienteManual: '', clienteId: ''
    });

    const [filtroMetodo, setFiltroMetodo] = useState('Todos');
    const [usarClienteRegistrado, setUsarClienteRegistrado] = useState(false);
    const [usarStock, setUsarStock] = useState(false);
    const [itemsStock, setItemsStock] = useState([]);
    const [prodSelec, setProdSelec] = useState("");
    const [cantSelec, setCantSelec] = useState(1);
    const [movimientosMP, setMovimientosMP] = useState([]);
    const [mostrarModalMP, setMostrarModalMP] = useState(false);
    const [cargandoMP, setCargandoMP] = useState(false);
    const [busquedaCliente, setBusquedaCliente] = useState('');
    const [busquedaProducto, setBusquedaProducto] = useState('');
    const [clientesFiltrados, setClientesFiltrados] = useState([]);
    const [productosFiltrados, setProductosFiltrados] = useState([]);


    useEffect(() => {
        axios.get(`${API_URL}/cajas/estado`).then(res => { setCajas(res.data); if (res.data.length > 0) setCajaActiva(res.data[0].id); });
        axios.get(`${API_URL}/clientes`).then(res => setClientes(res.data));
        axios.get(`${API_URL}/productos`).then(res => setProductos(res.data));
    }, []);

    useEffect(() => { if (cajaActiva) cargarDatosCaja(cajaActiva); }, [cajaActiva]);

    useEffect(() => {
        if (busquedaCliente.length >= 2) {
            const filtrados = clientes.filter(c =>
                formatNombre(c).toLowerCase().includes(busquedaCliente.toLowerCase())
            );
            setClientesFiltrados(filtrados.slice(0, 10));
        } else {
            setClientesFiltrados([]);
        }
    }, [busquedaCliente, clientes]);

    useEffect(() => {
        if (busquedaProducto.length >= 2) {
            const filtrados = productos.filter(p =>
                p.nombre.toLowerCase().includes(busquedaProducto.toLowerCase())
            );
            setProductosFiltrados(filtrados.slice(0, 10));
        } else {
            setProductosFiltrados([]);
        }
    }, [busquedaProducto, productos]);


    const cargarDatosCaja = (id) => {
        axios.get(`${API_URL}/cajas/estado`).then(res => {
            const actual = res.data.find(c => c.id == id);
            setInfoSesion(actual ? { sesion_id: actual.sesion_id, saldo_inicial: actual.saldo_inicial, saldo_calculado: actual.saldo_calculado_efectivo } : null);
            setCajas(res.data);
        });
        axios.get(`${API_URL}/movimientos?caja_id=${id}&solo_abierta=true`).then(res => setMovimientos(res.data));
    };

    const devolverMovimiento = async (movimiento) => {
        // No permitir devolución de EGRESOS (salidas de caja)
        if (movimiento.tipo === 'EGRESO') {
            Swal.fire({
                icon: 'error',
                title: 'Operación no permitida',
                text: 'No se pueden devolver salidas de dinero (egresos). Solo ingresos pueden revertirse.'
            });
            return;
        }

        const matchVenta = movimiento.descripcion.match(/Venta #(\d+)/i);
        const matchCobroFac = movimiento.descripcion.match(/Cobro Fac(tura)? #(\d+)/i);
        const matchCobroCta = movimiento.descripcion.match(/Cobro Cta #(\d+)/i);

        let titulo = '¿Devolver este movimiento?';
        let texto = 'Se descontará el monto de la caja.';
        let icono = 'warning';

        if (matchVenta || matchCobroFac) {
            titulo = '⚠️ Factura Detectada';
            texto = 'Este movimiento está asociado a una FACTURA. Para anularla, debes emitir una NOTA DE CRÉDITO en AFIP. Esta acción solo revertirá el registro en caja, NO anula la factura fiscalmente.';
            icono = 'error';
        } else if (matchCobroCta) {
            titulo = '⚠️ Cuenta Corriente Detectada';
            texto = 'Este movimiento es un cobro de cuenta corriente. Al devolverlo, se restaurará el saldo de la cuenta corriente al estado previo.';
            icono = 'warning';
        }

        const result = await Swal.fire({
            title: titulo,
            html: `<p>${texto}</p><p style="margin-top:15px;"><strong>Monto:</strong> $${movimiento.monto}</p><p><strong>Descripción:</strong> ${movimiento.descripcion}</p>`,
            icon: icono,
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: 'Sí, devolver',
            cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
            // Solicitar método de devolución
            const { value: metodoDevolucion } = await Swal.fire({
                title: 'Método de Devolución',
                html: '<p>Selecciona cómo se devolverá el dinero:</p>',
                input: 'select',
                inputOptions: {
                    'Efectivo': 'Efectivo',
                    'Débito/QR': 'Débito/QR',
                    'Transferencia': 'Transferencia',
                    'Crédito': 'Crédito',
                    'Cheque': 'Cheque'
                },
                inputPlaceholder: 'Selecciona un método',
                showCancelButton: true,
                inputValidator: (value) => {
                    if (!value) {
                        return 'Debes seleccionar un método de devolución';
                    }
                }
            });

            if (!metodoDevolucion) return;

            try {
                await axios.post(`${API_URL}/movimientos/${movimiento.id}/devolver`, {
                    es_factura: !!(matchVenta || matchCobroFac),
                    es_cuenta_corriente: !!matchCobroCta,
                    cuenta_id: matchCobroCta ? parseInt(matchCobroCta[1]) : null,
                    metodo_devolucion: metodoDevolucion
                });

                Swal.fire('Devuelto', `Movimiento revertido correctamente (${metodoDevolucion}).`, 'success');
                cargarDatosCaja(cajaActiva);
            } catch (error) {
                Swal.fire('Error', error.response?.data?.error || 'Error al devolver movimiento', 'error');
            }
        }
    };

    const sincronizarMP = async () => {
        try {
            setCargandoMP(true);
            const hoy = new Date().toISOString().split('T')[0];
            const res = await axios.get(`${API_URL}/mercadopago/movimientos`, {
                params: { fecha_desde: hoy, fecha_hasta: hoy }
            });
            setMovimientosMP(res.data);
            setMostrarModalMP(true);
        } catch (error) {
            Swal.fire('Error', error.response?.data?.error || error.message, 'error');
        } finally {
            setCargandoMP(false);
        }
    };

    const registrarEnCaja = async (movMP) => {
        const result = await Swal.fire({
            title: '¿Registrar en caja?',
            html: `Monto neto: <strong>$${movMP.monto_neto.toFixed(2)}</strong><br><small>Comisión MP ya descontada: $${movMP.comision.toFixed(2)}</small>`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, registrar',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;

        try {
            await axios.post(`${API_URL}/mercadopago/registrar-en-caja`, {
                id_mp: movMP.id_mp,
                monto_neto: movMP.monto_neto,
                concepto: movMP.concepto,
                caja_id: cajaActiva,
                usuario: usuario.nombre || 'Sistema MP'
            });
            Swal.fire('✅ Registrado', 'Movimiento registrado en caja exitosamente', 'success');
            cargarDatosCaja(cajaActiva);
            sincronizarMP();
        } catch (error) {
            Swal.fire('Error', error.response?.data?.error || error.message, 'error');
        }
    };


    const abrirDetalleMovimiento = async (movimiento, e) => {
        if (e.target.closest('button')) return;

        console.log('Click en movimiento:', movimiento.descripcion);

        const matchVenta = movimiento.descripcion.match(/Venta #(\d+)/i);
        const matchCobroFac = movimiento.descripcion.match(/Cobro Fac(tura)? #(\d+)/i); // Acepta "Fac" o "Factura"
        const matchCobroCta = movimiento.descripcion.match(/Cobro Cta #(\d+)/i);
        const matchOrden = movimiento.descripcion.match(/(?:Pago|Seña|Abono).*Orden #(\d+)/i);
        const matchMP = movimiento.descripcion.match(/\(MP-(\d+)\)/i);

        console.log('matchVenta:', matchVenta);
        console.log('matchCobroFac:', matchCobroFac);
        console.log('matchCobroCta:', matchCobroCta);
        console.log('matchOrden:', matchOrden);
        console.log('matchMP:', matchMP);

        if (matchCobroCta) {
            const cuentaId = parseInt(matchCobroCta[1]);
            console.log('Abriendo detalle de cuenta corriente #:', cuentaId);

            try {
                const responseCuenta = await axios.get(`${API_URL}/cuentas-personales/${cuentaId}`);
                const cuenta = responseCuenta.data;

                if (!cuenta) {
                    Swal.fire('No encontrado', 'No se pudo encontrar la cuenta corriente', 'error');
                    return;
                }

                const responseItems = await axios.get(`${API_URL}/cuentas-personales/${cuentaId}/items`);
                const items = responseItems.data;

                Swal.fire({
                    title: `Abono - Cuenta Corriente #${cuentaId}`,
                    html: `
                        <div style="text-align:left;">
                            <p><strong>Cuenta:</strong> ${cuenta.nombre_cuenta || `Cuenta #${cuentaId}`}</p>
                            <p><strong>Descripción:</strong> ${cuenta.descripcion || '-'}</p>
                            <p><strong>Monto Total:</strong> $${parseFloat(cuenta.monto_inicial || 0).toFixed(2)}</p>
                            <p><strong>Saldo Actual:</strong> <span style="color:#d32f2f; font-weight:bold">$${parseFloat(cuenta.saldo_actual || 0).toFixed(2)}</span></p>
                            <p style="color:#ff6f00;"><strong>Abono a cuenta corriente</strong></p>
                            <hr>
                            <h4>Items de la Cuenta:</h4>
                            <table style="width:100%; font-size:0.9rem;">
                                <thead>
                                    <tr style="border-bottom:2px solid #ddd;">
                                        <th>Tipo</th>
                                        <th>Descripción</th>
                                        <th>Cant.</th>
                                        <th>Precio</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${items.map(item => `
                                        <tr>
                                            <td><span style="font-size:0.7rem; background:#e3f2fd; color:#0d47a1; padding:2px 4px; border-radius:3px;">${item.tipo_item}</span></td>
                                            <td>${item.descripcion || item.nombre || '-'}</td>
                                            <td>${item.cantidad || 1}</td>
                                            <td>$${parseFloat(item.precio || 0).toFixed(2)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                            <div style="margin-top:20px; display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                                <button onclick="window.verCuentaCorriente(${cuenta.cliente_id}, ${cuentaId})" 
                                        style="background:#ff6f00; color:white; padding:12px 24px; 
                                               border:none; border-radius:6px; cursor:pointer; font-weight:bold;
                                               box-shadow:0 2px 5px rgba(0,0,0,0.2); transition:background 0.2s;
                                               display:inline-flex; align-items:center; gap:8px;"
                                        onmouseover="this.style.background='#e65100'"
                                        onmouseout="this.style.background='#ff6f00'">
                                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                                        <path d="M1 3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1H1zm7 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>
                                        <path d="M0 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V5zm3 0a2 2 0 0 1-2 2v4a2 2 0 0 1 2 2h10a2 2 0 0 1 2-2V7a2 2 0 0 1-2-2H3z"/>
                                    </svg>
                                    Ver Cuenta Corriente Completa
                                </button>
                            </div>
                        </div>
                    `,
                    width: 650,
                    confirmButtonText: 'Cerrar',
                    didOpen: () => {
                        window.verCuentaCorriente = (clienteId, cuentaId) => {
                            Swal.close();
                            navigate('/cuentas-corrientes', {
                                state: {
                                    cuentaId: cuentaId,
                                    clienteId: clienteId
                                }
                            });
                        };
                    },
                    willClose: () => {
                        delete window.verCuentaCorriente;
                    }
                });
            } catch (error) {
                console.error('Error al buscar cuenta:', error);
                Swal.fire('Error', 'Error al buscar la cuenta corriente', 'error');
            }
            return;
        }

        if (matchVenta || matchCobroFac) {
            const numero = parseInt(matchVenta ? matchVenta[1] : matchCobroFac[2]);
            const esCobroFac = !!matchCobroFac;
            const esVenta = !!matchVenta;

            console.log('Buscando factura #:', numero, 'Venta?:', esVenta, 'Cobro Fac?:', esCobroFac);

            try {
                const response = await axios.get(`${API_URL}/historial?tipo=factura`);

                const factura = esVenta
                    ? response.data.find(f => parseInt(f.nro_comprobante) === numero || f.nro_comprobante === numero)
                    : response.data.find(f => f.id === numero);

                console.log('Factura encontrada:', factura);

                if (factura) {
                    const detalle = await axios.get(`${API_URL}/ventas/${factura.id}/detalle`);

                    let titulo = `Factura #${String(factura.nro_comprobante).padStart(8, '0')}`;
                    if (esCobroFac) titulo = `Cobro - ${titulo}`;

                    Swal.fire({
                        title: titulo,
                        html: `
                            <div style="text-align:left;">
                                <p><strong>Cliente:</strong> ${factura.cliente_nombre} ${factura.cliente_apellido || ''}</p>
                                <p><strong>Fecha:</strong> ${new Date(factura.fecha_emision).toLocaleDateString('es-AR')}</p>
                                <p><strong>Total:</strong> $${factura.importe_total}</p>
                                ${esVenta ? '<p style="color:#2e7d32;"><strong>Venta al contado</strong></p>' : ''}
                                ${esCobroFac ? '<p style="color:#1976d2;"><strong>Cobro de factura en cuenta corriente</strong></p>' : ''}
                                <hr>
                                <h4>Productos:</h4>
                                <table style="width:100%; font-size:0.9rem;">
                                    <thead>
                                        <tr style="border-bottom:2px solid #ddd;">
                                            <th>Cant.</th>
                                            <th>Descripción</th>
                                            <th>Precio</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${detalle.data.map(item => `
                                            <tr>
                                                <td>${item.cantidad}</td>
                                                <td>${item.descripcion}</td>
                                                <td>$${parseFloat(item.precio_unitario).toFixed(2)}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                                <div style="margin-top:20px; display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                                    ${factura.ruta_pdf ? `
                                        <a href="${API_URL}/docs/${factura.ruta_pdf}" target="_blank" 
                                           style="display:inline-flex; align-items:center; gap:8px; 
                                                  background:#d32f2f; color:white; padding:12px 24px; 
                                                  border-radius:6px; text-decoration:none; font-weight:bold;
                                                  box-shadow:0 2px 5px rgba(0,0,0,0.2); transition:background 0.2s;"
                                           onmouseover="this.style.background='#b71c1c'"
                                           onmouseout="this.style.background='#d32f2f'">
                                            <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                                                <path d="M14 14V4.5L9.5 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2zM9.5 3A1.5 1.5 0 0 0 11 4.5h2V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h5.5v2z"/>
                                                <path d="M4.603 14.087a.81.81 0 0 1-.438-.42c-.195-.388-.13-.776.08-1.102.198-.307.526-.568.897-.787a7.68 7.68 0 0 1 1.482-.645 19.697 19.697 0 0 0 1.062-2.227 7.269 7.269 0 0 1-.43-1.295c-.086-.4-.119-.796-.046-1.136.075-.354.274-.672.65-.823.192-.077.4-.12.602-.077a.7.7 0 0 1 .477.365c.088.164.12.356.127.538.007.188-.012.396-.047.614-.084.51-.27 1.134-.52 1.794a10.954 10.954 0 0 0 .98 1.686 5.753 5.753 0 0 1 1.334.05c.364.066.734.195.96.465.12.144.193.32.2.518.007.192-.047.382-.138.563a1.04 1.04 0 0 1-.354.416.856.856 0 0 1-.51.138c-.331-.014-.654-.196-.933-.417a5.712 5.712 0 0 1-.911-.95 11.651 11.651 0 0 0-1.997.406 11.307 11.307 0 0 1-1.02 1.51c-.292.35-.609.656-.927.787a.793.793 0 0 1-.58.029zm1.379-1.901c-.166.076-.32.156-.459.238-.328.194-.541.383-.647.547-.094.145-.096.25-.04.361.01.022.02.036.026.044a.266.266 0 0 0 .035-.012c.137-.056.355-.235.635-.572a8.18 8.18 0 0 0 .45-.606zm1.64-1.33a12.71 12.71 0 0 1 1.01-.193 11.744 11.744 0 0 1-.51-.858 20.801 20.801 0 0 1-.5 1.05zm2.446.45c.15.163.296.3.435.41.24.19.407.253.498.256a.107.107 0 0 0 .07-.015.307.307 0 0 0 .094-.125.436.436 0 0 0 .059-.2.095.095 0 0 0-.026-.063c-.052-.062-.2-.152-.518-.209a3.876 3.876 0 0 0-.612-.053zM8.078 7.8a6.7 6.7 0 0 0 .2-.828c.031-.188.043-.343.038-.465a.613.613 0 0 0-.032-.198.517.517 0 0 0-.145.04c-.087.035-.158.106-.196.283-.04.192-.03.469.046.822.024.111.054.227.09.346z"/>
                                            </svg>
                                            Ver PDF
                                        </a>
                                    ` : ''}
                                </div>
                            </div>
                        `,
                        width: 650,
                        confirmButtonText: 'Cerrar'
                    });
                } else {
                    Swal.fire('No encontrado', 'No se pudo encontrar la factura asociada', 'warning');
                }
            } catch (error) {
                console.error(error);
                Swal.fire('Error', 'No se pudo cargar el detalle', 'error');
            }
            return;
        }

        if (matchOrden) {
            const ordenId = parseInt(matchOrden[1]);
            console.log('Abriendo detalle de orden #:', ordenId);

            Swal.fire({
                title: `Pago - Orden #${ordenId}`,
                html: `
                    <div style="text-align:left;">
                        <p><strong>Descripción:</strong> ${movimiento.descripcion}</p>
                        <p><strong>Monto:</strong> $${movimiento.monto}</p>
                        <p><strong>Método:</strong> ${movimiento.metodo_pago}</p>
                        <p><strong>Fecha:</strong> ${new Date(movimiento.fecha).toLocaleString('es-AR')}</p>
                        <p style="color:#ff6f00;"><strong>Pago de orden</strong></p>
                        <div style="margin-top:20px; display:flex; gap:10px; justify-content:center;">
                            <button onclick="window.irAOrden(${ordenId})" 
                                    style="background:#1976d2; color:white; padding:12px 24px; 
                                           border:none; border-radius:6px; cursor:pointer; font-weight:bold;
                                           box-shadow:0 2px 5px rgba(0,0,0,0.2); transition:background 0.2s;
                                           display:inline-flex; align-items:center; gap:8px;"
                                    onmouseover="this.style.background='#1565c0'"
                                    onmouseout="this.style.background='#1976d2'">
                                <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                                    <path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492zM5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0z"/>
                                    <path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.434 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52l-.094-.319z"/>
                                </svg>
                                Ver Orden Completa
                            </button>
                        </div>
                    </div>
                `,
                width: 500,
                confirmButtonText: 'Cerrar',
                didOpen: () => {
                    window.irAOrden = (ordenId) => {
                        Swal.close();
                        navigate('/ordenes', {
                            state: { ordenId: ordenId }
                        });
                    };
                },
                willClose: () => {
                    delete window.irAOrden;
                }
            });
            return;
        }

        if (matchMP) {
            const mpId = matchMP[1];
            console.log('Abriendo detalle de movimiento MP #:', mpId);

            Swal.fire({
                title: `Transferencia Mercado Pago`,
                html: `
                    <div style="text-align:left;">
                        <p><strong>Descripción:</strong> ${movimiento.descripcion}</p>
                        <p><strong>Monto:</strong> $${movimiento.monto}</p>
                        <p><strong>Método:</strong> ${movimiento.metodo_pago}</p>
                        <p><strong>Fecha:</strong> ${new Date(movimiento.fecha).toLocaleString('es-AR')}</p>
                        <p style="color:#00a650;"><strong>Transferencia de Mercado Pago</strong></p>
                        <div style="margin-top:20px; display:flex; gap:10px; justify-content:center;">
                            <button onclick="window.irAMercadoPago('${mpId}')" 
                                    style="background:#00a650; color:white; padding:12px 24px; 
                                           border:none; border-radius:6px; cursor:pointer; font-weight:bold;
                                           box-shadow:0 2px 5px rgba(0,0,0,0.2); transition:background 0.2s;
                                           display:inline-flex; align-items:center; gap:8px;"
                                    onmouseover="this.style.background='#009844'"
                                    onmouseout="this.style.background='#00a650'">
                                <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                                    <path d="M0 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V4zm2-1a1 1 0 0 0-1 1v1h14V4a1 1 0 0 0-1-1H2zm13 4H1v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7z"/>
                                    <path d="M2 10a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-1z"/>
                                </svg>
                                Ver en Mercado Pago
                            </button>
                        </div>
                    </div>
                `,
                width: 500,
                confirmButtonText: 'Cerrar',
                didOpen: () => {
                    window.irAMercadoPago = (mpId) => {
                        Swal.close();
                        navigate('/mercadopago', {
                            state: { buscarMP: mpId }
                        });
                    };
                },
                willClose: () => {
                    delete window.irAMercadoPago;
                }
            });
            return;
        } else {
            let htmlProductos = '';
            if (movimiento.productos_vinculados && movimiento.productos_vinculados.length > 0) {
                htmlProductos = `
                    <hr style="margin:15px 0;">
                    <h4 style="color:#1976d2; margin-bottom:10px;">📦 Productos Vinculados</h4>
                    <table style="width:100%; font-size:0.9rem; border-collapse:collapse;">
                        <thead>
                            <tr style="background:#e3f2fd; border-bottom:2px solid #1976d2;">
                                <th style="padding:8px; text-align:left;">Producto</th>
                                <th style="padding:8px; text-align:center;">Cantidad</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${movimiento.productos_vinculados.map(p => `
                                <tr style="border-bottom:1px solid #ddd;">
                                    <td style="padding:8px;">${p.nombre}</td>
                                    <td style="padding:8px; text-align:center; font-weight:bold;">${p.cantidad}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                `;
            }

            Swal.fire({
                title: 'Detalle del Movimiento',
                html: `
                    <div style="text-align:left;">
                        <p><strong>Tipo:</strong> ${movimiento.tipo}</p>
                        <p><strong>Monto:</strong> $${movimiento.monto}</p>
                        <p><strong>Descripción:</strong> ${movimiento.descripcion}</p>
                        <p><strong>Cliente:</strong> ${movimiento.cliente_nombre || 'N/A'}</p>
                        <p><strong>Método:</strong> ${movimiento.metodo_pago}</p>
                        <p><strong>Usuario:</strong> ${movimiento.usuario}</p>
                        <p><strong>Fecha:</strong> ${new Date(movimiento.fecha).toLocaleString('es-AR')}</p>
                        ${htmlProductos}
                    </div>
                `,
                confirmButtonText: 'Cerrar'
            });
        }
    };

    const agregarItemStock = () => { if (!prodSelec) return; const p = productos.find(x => x.id == prodSelec); if (p) { setItemsStock([...itemsStock, { id: p.id, nombre: p.nombre, cantidad: parseInt(cantSelec) }]); setProdSelec(""); setCantSelec(1); } };
    const quitarItemStock = (idx) => { const n = [...itemsStock]; n.splice(idx, 1); setItemsStock(n); };

    const registrarMovimiento = (e) => {
        e.preventDefault();
        let nombreFinal = formMov.clienteManual;
        if (usarClienteRegistrado && formMov.clienteId) {
            const c = clientes.find(x => x.id == formMov.clienteId);
            if (c) nombreFinal = formatNombre(c);
        }

        const data = {
            caja_id: cajaActiva,
            tipo: formMov.tipo,
            monto: parseFloat(formMov.monto),
            descripcion: formMov.descripcion,
            metodo_pago: formMov.metodo,
            cliente_nombre: nombreFinal,
            items_stock: (formMov.tipo === 'INGRESO' && usarStock) ? itemsStock : [],
            usuario: usuario.nombre
        };

        axios.post(`${API_URL}/movimientos`, data).then(() => {
            setTimeout(() => {
                Swal.fire({
                    icon: 'success',
                    title: 'Registrado',
                    text: 'Movimiento guardado con éxito',
                    timer: 1500,
                    showConfirmButton: false
                });
                setModalMov(false);
                setItemsStock([]);
                setUsarStock(false);
                cargarDatosCaja(cajaActiva);
            }, 100);
        });
    };

    const abrirCaja = () => {
        axios.post(`${API_URL}/cajas/abrir`, { caja_id: cajaActiva, saldo_inicial: saldoInicialInput || 0 })
            .then(() => {
                Swal.fire('Caja Abierta', 'La sesión ha comenzado.', 'success');
                setModalApertura(false);
                cargarDatosCaja(cajaActiva);
            })
            .catch(e => Swal.fire('Error', e.response?.data?.message || 'Error al abrir caja', 'error'));
    };

    const cerrarCaja = async () => {
        const result = await Swal.fire({
            title: '¿Cerrar caja?',
            text: "Se finalizará la sesión actual.",
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, cerrar',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;

        // Mostrar loading mientras se procesa
        Swal.fire({
            title: 'Cerrando caja...',
            html: 'Generando resumen y enviando correo electrónico.<br><br><div class="spinner"></div>',
            allowOutsideClick: false,
            allowEscapeKey: false,
            showConfirmButton: false,
            didOpen: () => {
                // Agregar estilos del spinner si no existen
                if (!document.getElementById('swal-spinner-style')) {
                    const style = document.createElement('style');
                    style.id = 'swal-spinner-style';
                    style.textContent = `
                        .spinner {
                            border: 4px solid #f3f3f3;
                            border-top: 4px solid #3498db;
                            border-radius: 50%;
                            width: 40px;
                            height: 40px;
                            animation: spin 1s linear infinite;
                            margin: 20px auto;
                        }
                        @keyframes spin {
                            0% { transform: rotate(0deg); }
                            100% { transform: rotate(360deg); }
                        }
                    `;
                    document.head.appendChild(style);
                }
            }
        });

        try {
            const res = await axios.post(`${API_URL}/cajas/cerrar`, {
                caja_id: cajaActiva,
                saldo_final_real: saldoFinalRealInput || 0,
                email_copia: enviarCopia ? emailCopia : null
            });

            Swal.fire({
                title: 'Caja Cerrada',
                text: `Diferencia de caja: $${res.data.diferencia}`,
                icon: 'success',
                confirmButtonText: 'OK'
            });

            setModalCierre(false);
            setSaldoFinalRealInput("");
            cargarDatosCaja(cajaActiva);
        } catch (error) {
            Swal.fire({
                title: 'Error',
                text: error.response?.data?.error || 'No se pudo cerrar la caja',
                icon: 'error'
            });
        }
    };

    const cajaSeleccionada = cajas.find(c => c.id == cajaActiva) || { nombre: 'Cargando...' };
    const estaAbierta = infoSesion && infoSesion.sesion_id;

    // Cálculos de saldos totales
    const saldoEfectivo = estaAbierta ? parseFloat(infoSesion.saldo_calculado || 0) : 0;
    const totalDigital = movimientos
        .filter(m => m.metodo_pago !== 'Efectivo')
        .reduce((acc, m) => m.tipo === 'INGRESO' ? acc + parseFloat(m.monto || 0) : acc - parseFloat(m.monto || 0), 0);

    const saldoTotal = saldoEfectivo + totalDigital;

    return (
        <div>
            <div className="module-header" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <h1 style={{ marginBottom: '15px' }}>Control de Caja</h1>
                <div style={{ display: 'flex', gap: '15px', width: '100%' }}>
                    {cajas.map(c => (
                        <button key={c.id} onClick={() => setCajaActiva(c.id)} style={{ flex: 1, padding: '15px', borderRadius: '8px', border: 'none', cursor: 'pointer', background: cajaActiva === c.id ? '#0d47a1' : 'white', color: cajaActiva === c.id ? 'white' : '#333', fontSize: '1.2rem', fontWeight: 'bold', boxShadow: '0 2px 4px rgba(0,0,0,0.1)', transition: '0.2s', borderBottom: cajaActiva === c.id ? '4px solid #002171' : '4px solid #ddd' }}>{c.nombre}</button>
                    ))}
                </div>
            </div>

            {!estaAbierta ? (
                <div style={{ background: '#ffebee', padding: '30px', textAlign: 'center', border: '2px solid #ef5350', borderRadius: '8px' }}><FaLock size={40} color="#e53935" /><h3 style={{ color: '#c62828' }}>Caja Cerrada</h3><button className="btn-primary" style={{ margin: '20px auto' }} onClick={() => setModalApertura(true)}>Abrir Caja</button></div>
            ) : (
                <>
                    <div style={{ background: 'linear-gradient(135deg, #1e88e5 0%, #1565c0 100%)', color: 'white', padding: '25px', borderRadius: '10px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.2)' }}>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: 0.9 }}>
                                <FaLockOpen /> <span>SESIÓN ABIERTA - TOTAL GLOBAL</span>
                            </div>
                            <h1 style={{ margin: '10px 0', fontSize: '3.5rem', color: 'white' }}>${saldoTotal.toFixed(2)}</h1>
                            <div style={{ display: 'flex', gap: '20px', marginTop: '10px', fontSize: '1.1rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <small style={{ opacity: 0.8, fontSize: '0.8rem' }}>Efectivo (Caja)</small>
                                    <span style={{ fontWeight: 'bold' }}>${saldoEfectivo.toFixed(2)}</span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <small style={{ opacity: 0.8, fontSize: '0.8rem' }}>Digital / Otros</small>
                                    <span style={{ fontWeight: 'bold', color: '#b3e5fc' }}>${totalDigital.toFixed(2)}</span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', borderLeft: '1px solid rgba(255,255,255,0.3)', paddingLeft: '20px' }}>
                                    <small style={{ opacity: 0.8, fontSize: '0.8rem' }}>Cambio Inicial</small>
                                    <span>${parseFloat(infoSesion.saldo_inicial || 0).toFixed(2)}</span>
                                </div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <button className="btn-light" onClick={() => { setFormMov({ ...formMov, tipo: 'INGRESO' }); setModalMov(true) }} style={{ background: 'white', color: '#2e7d32', padding: '12px 20px', borderRadius: '6px', border: 'none', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '1rem' }}> <FaPlus /> Ingreso</button>
                                <button className="btn-light" onClick={() => { setFormMov({ ...formMov, tipo: 'EGRESO' }); setModalMov(true) }} style={{ background: 'white', color: '#c62828', padding: '12px 20px', borderRadius: '6px', border: 'none', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '1rem' }}> <FaTrash /> Gasto</button>
                            </div>
                            <button className="btn-light" onClick={() => setModalCierre(true)} style={{ background: '#b71c1c', color: 'white', padding: '10px', borderRadius: '6px', border: 'none', marginTop: '5px' }}>Cerrar Caja</button>
                        </div>
                    </div>

                    {/* Filtros de método de pago */}
                    <div className="filter-group" style={{ marginBottom: '15px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        {['Todos', 'Efectivo', 'Débito/QR', 'Transferencia', 'Crédito', 'Cheque'].map(metodo => (
                            <button
                                key={metodo}
                                className={`filter-btn ${filtroMetodo === metodo ? 'active' : ''}`}
                                onClick={() => setFiltroMetodo(metodo)}
                                style={{ padding: '8px 15px', borderRadius: '6px', border: '1px solid #ddd', background: filtroMetodo === metodo ? '#1976d2' : 'white', color: filtroMetodo === metodo ? 'white' : '#333', cursor: 'pointer', fontWeight: filtroMetodo === metodo ? 'bold' : 'normal' }}
                            >
                                {metodo}
                            </button>
                        ))}
                    </div>

                    <div className="table-container"><table><thead><tr><th>Fecha y Hora</th><th>Descripción</th><th>Cliente</th><th>Método</th><th>Monto</th><th>Usuario</th><th>Acción</th></tr></thead><tbody>{movimientos.filter(m => filtroMetodo === 'Todos' || m.metodo_pago === filtroMetodo).map(m => {
                        const esDevolución = m.descripcion && m.descripcion.toUpperCase().includes('DEVOLUCIÓN');
                        return (<tr key={m.id} onClick={(e) => abrirDetalleMovimiento(m, e)} style={{ cursor: 'pointer' }}><td>{new Date(m.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' })} {new Date(m.fecha).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td><td>{m.descripcion}{m.productos_vinculados && m.productos_vinculados.length > 0 && (<div style={{ fontSize: '0.75rem', color: '#666', marginTop: '3px' }}>📦 {m.productos_vinculados.map(p => `${p.cantidad}x ${p.nombre}`).join(', ')}</div>)}</td><td>{m.cliente_nombre}</td><td>{m.metodo_pago}</td><td style={{ color: m.tipo === 'INGRESO' ? 'green' : 'red', fontWeight: 'bold' }}>{m.tipo === 'INGRESO' ? '+' : '-'} ${m.monto}</td><td style={{ fontSize: '0.8rem', color: '#666' }}>{m.usuario}</td><td style={{ textAlign: 'center' }}>{!esDevolución && (<button onClick={(e) => { e.stopPropagation(); devolverMovimiento(m); }} style={{ border: 'none', background: '#ff9800', color: 'white', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }} title="Devolver"><FaUndo /></button>)}</td></tr>);
                    })}</tbody></table></div>
                </>
            )}

            {/* Modales (Sin cambios mayores, solo visuales ya aplicados) */}
            {modalMov && (
                <div className="modal-overlay"><div className="modal-content">
                    <h3>Registrar {formMov.tipo}</h3>
                    <form onSubmit={registrarMovimiento}>
                        <div className="row"><div className="col"><label>Monto</label><input type="number" className="form-input" required value={formMov.monto} onChange={e => setFormMov({ ...formMov, monto: e.target.value })} /></div><div className="col"><label>Medio</label><select className="form-input" value={formMov.metodo} onChange={e => setFormMov({ ...formMov, metodo: e.target.value })}><option>Efectivo</option><option>Débito/QR</option><option>Transferencia</option><option>Crédito</option><option>Cheque</option></select></div></div>
                        <div className="form-group"><label>Descripción</label><input className="form-input" required value={formMov.descripcion} onChange={e => setFormMov({ ...formMov, descripcion: e.target.value })} /></div>
                        <div className="form-group" style={{ background: '#f5f5f5', padding: '15px', borderRadius: '8px', border: '1px solid #ddd' }}><label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', marginBottom: '10px', fontWeight: 'bold', color: '#333' }}><input type="checkbox" checked={usarClienteRegistrado} onChange={e => setUsarClienteRegistrado(e.target.checked)} style={{ marginRight: '10px', transform: 'scale(1.2)' }} /> Usar Cliente Registrado</label>{usarClienteRegistrado ? (<div style={{ position: 'relative' }}><input className="form-input" placeholder="Buscar cliente..." value={busquedaCliente} onChange={e => setBusquedaCliente(e.target.value)} />{clientesFiltrados.length > 0 && (<div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid #ddd', borderRadius: '5px', maxHeight: '150px', overflowY: 'auto', zIndex: 1000, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>{clientesFiltrados.map(c => (<div key={c.id} onClick={() => { setFormMov({ ...formMov, clienteId: c.id }); setBusquedaCliente(formatNombre(c)); setClientesFiltrados([]); }} style={{ padding: '10px', cursor: 'pointer', borderBottom: '1px solid #eee', transition: 'background 0.2s' }} onMouseEnter={e => e.target.style.background = '#f5f5f5'} onMouseLeave={e => e.target.style.background = 'white'}>{formatNombre(c)}</div>))}</div>)}</div>) : <input className="form-input" placeholder="Nombre manual" value={formMov.clienteManual} onChange={e => setFormMov({ ...formMov, clienteManual: e.target.value })} />}</div>
                        {formMov.tipo === 'INGRESO' && (<><div style={{ color: '#c62828', background: '#ffebee', padding: '10px', borderRadius: '5px', marginTop: '15px', marginBottom: '5px', fontSize: '0.9rem', border: '1px solid #ef9a9a', display: 'flex', alignItems: 'center' }}><FaExclamationTriangle style={{ marginRight: '8px' }} /><span>Si deseas descontar stock, <strong>activa la casilla</strong>.</span></div><div className="form-group" style={{ background: '#f5f5f5', padding: '15px', borderRadius: '8px', border: '1px solid #ddd' }}><label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', marginBottom: '10px', fontWeight: 'bold', color: '#333' }}><input type="checkbox" checked={usarStock} onChange={e => setUsarStock(e.target.checked)} style={{ marginRight: '10px', transform: 'scale(1.2)' }} /> Vincular Productos (Restar Stock)</label>{usarStock && (<div style={{ background: 'white', padding: '10px', borderRadius: '5px', border: '1px solid #eee' }}><div style={{ display: 'flex', gap: '5px', marginBottom: '10px', position: 'relative' }}><div style={{ flex: 2, position: 'relative' }}><input className="form-input" placeholder="Buscar producto..." value={busquedaProducto} onChange={e => setBusquedaProducto(e.target.value)} />{productosFiltrados.length > 0 && (<div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid #ddd', borderRadius: '5px', maxHeight: '150px', overflowY: 'auto', zIndex: 1000, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>{productosFiltrados.map(p => (<div key={p.id} onClick={() => { setProdSelec(p.id); setBusquedaProducto(p.nombre); setProductosFiltrados([]); }} style={{ padding: '10px', cursor: 'pointer', borderBottom: '1px solid #eee', transition: 'background 0.2s' }} onMouseEnter={e => e.target.style.background = '#f5f5f5'} onMouseLeave={e => e.target.style.background = 'white'}>{p.nombre} <span style={{ color: '#666', fontSize: '0.8rem' }}>(Stock: {p.stock_actual})</span></div>))}</div>)}</div><input type="number" className="form-input" value={cantSelec} onChange={e => setCantSelec(e.target.value)} style={{ width: '70px' }} min="1" /><button type="button" className="btn-primary" onClick={agregarItemStock} style={{ padding: '0 15px' }}><FaPlus /></button></div>{itemsStock.length > 0 && (<div style={{ marginTop: '10px', border: '1px solid #ddd', borderRadius: '5px', background: '#fafafa' }}><div style={{ padding: '8px', background: '#e3f2fd', borderBottom: '1px solid #ddd', fontWeight: 'bold', fontSize: '0.85rem', color: '#0d47a1' }}>Productos vinculados ({itemsStock.length})</div><div style={{ maxHeight: '150px', overflowY: 'auto' }}>{itemsStock.map((i, idx) => (<div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px', borderBottom: '1px solid #eee' }}><span style={{ fontSize: '0.9rem' }}>{i.nombre}</span><div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}><input type="number" value={i.cantidad} onChange={(e) => { const n = [...itemsStock]; n[idx].cantidad = parseInt(e.target.value) || 1; setItemsStock(n); }} style={{ width: '50px', padding: '4px', border: '1px solid #ddd', borderRadius: '3px', textAlign: 'center' }} min="1" /><span style={{ fontSize: '0.85rem', color: '#666' }}>unidades</span><button type="button" onClick={() => quitarItemStock(idx)} style={{ color: 'white', background: '#d32f2f', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}><FaTrash size={10} /></button></div></div>))}</div></div>)}</div>)}</div></>)}
                        <div className="modal-actions"><button type="button" className="btn-cancel" onClick={() => setModalMov(false)}>Cancelar</button><button type="submit" className="btn-primary">Guardar</button></div>
                    </form>
                </div></div>
            )}

            {modalApertura && (<div className="modal-overlay"><div className="modal-content" style={{ maxWidth: '300px' }}><h3>Abrir Caja</h3><input type="number" className="form-input" placeholder="Saldo Inicial" value={saldoInicialInput} onChange={e => setSaldoInicialInput(e.target.value)} /><div className="modal-actions"><button className="btn-cancel" onClick={() => setModalApertura(false)}>X</button><button className="btn-primary" onClick={abrirCaja}>Confirmar</button></div></div></div>)}
            {modalCierre && (<div className="modal-overlay"><div className="modal-content" style={{ maxWidth: '400px' }}><h3>Cerrar Caja</h3><div className="form-group"><label>Recuento Físico ($)</label><input type="number" className="form-input" value={saldoFinalRealInput} onChange={e => setSaldoFinalRealInput(e.target.value)} /></div><div className="form-group"><label style={{ display: 'flex', alignItems: 'center' }}><input type="checkbox" checked={enviarCopia} onChange={e => setEnviarCopia(e.target.checked)} style={{ marginRight: '5px' }} /> Enviar copia extra</label>{enviarCopia && <input className="form-input" placeholder="email@copia.com" value={emailCopia} onChange={e => setEmailCopia(e.target.value)} />}</div><div className="modal-actions"><button className="btn-cancel" onClick={() => setModalCierre(false)}>X</button><button className="btn-primary" onClick={cerrarCaja}>Confirmar</button></div></div></div>)}

            {/* Modal Mercado Pago */}
            {mostrarModalMP && (
                <div className="modal-overlay" style={{ zIndex: 9999 }}>
                    <div className="modal-content" style={{ maxWidth: '900px', maxHeight: '85vh', overflow: 'auto' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #00a650', paddingBottom: '15px', marginBottom: '20px' }}>
                            <h2 style={{ margin: 0, color: '#00a650', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                Mercado Pago - Transferencias del Día
                            </h2>
                            <button onClick={() => setMostrarModalMP(false)} className="modal-close-header">&times;</button>
                        </div>

                        {movimientosMP.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
                                <p style={{ fontSize: '1.2rem' }}>📭 No hay transferencias registradas hoy</p>
                                <small>Las transferencias aprobadas por Mercado Pago aparecerán aquí</small>
                            </div>
                        ) : (
                            <>
                                <div style={{ background: '#e8f5e9', padding: '15px', borderRadius: '8px', marginBottom: '20px' }}>
                                    <strong>📊 Total del día:</strong> ${movimientosMP.reduce((sum, m) => sum + m.monto_neto, 0).toFixed(2)} (neto)
                                    <br />
                                    <small style={{ color: '#666' }}>Se muestran solo transferencias de cuenta MP (no incluye pagos con tarjeta)</small>
                                </div>

                                <div className="table-container">
                                    <table>
                                        <thead>
                                            <tr style={{ background: '#00a650', color: 'white' }}>
                                                <th>Fecha</th>
                                                <th>Concepto</th>
                                                <th>Cliente</th>
                                                <th>Monto Bruto</th>
                                                <th>Comisión</th>
                                                <th>Neto</th>
                                                <th>Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {movimientosMP.map(mov => {
                                                const yaRegistrado = mov.concepto.includes('(MP-');
                                                return (
                                                    <tr key={mov.id_mp} style={{ opacity: yaRegistrado ? 0.5 : 1 }}>
                                                        <td style={{ fontSize: '0.85rem' }}>{mov.fecha}</td>
                                                        <td>{mov.concepto}</td>
                                                        <td style={{ fontSize: '0.85rem' }}>{mov.cliente_email}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 'bold' }}>${mov.monto_bruto.toFixed(2)}</td>
                                                        <td style={{ textAlign: 'right', color: '#c62828' }}>-${mov.comision.toFixed(2)}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 'bold', color: '#2e7d32', fontSize: '1.1rem' }}>${mov.monto_neto.toFixed(2)}</td>
                                                        <td style={{ textAlign: 'center' }}>
                                                            <button
                                                                onClick={() => registrarEnCaja(mov)}
                                                                style={{
                                                                    background: '#1976d2',
                                                                    color: 'white',
                                                                    padding: '8px 15px',
                                                                    border: 'none',
                                                                    borderRadius: '5px',
                                                                    cursor: 'pointer',
                                                                    fontSize: '0.9rem',
                                                                    fontWeight: 'bold'
                                                                }}
                                                            >
                                                                ✅ Registrar
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}

                        <div className="modal-actions" style={{ marginTop: '20px' }}>
                            <button className="btn-secondary" onClick={sincronizarMP}>🔄 Refrescar</button>
                            <button className="btn-cancel" onClick={() => setMostrarModalMP(false)}>Cerrar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};







// ==========================================
//       MERCADO PAGO 
// ==========================================
const MercadoPago = ({ usuario }) => {
    const [transferencias, setTransferencias] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [nuevosIds, setNuevosIds] = useState([]);
    const [cajas, setCajas] = useState([]);
    const [cajaDestino, setCajaDestino] = useState(null);
    const [config, setConfig] = useState({});

    const hace7Dias = new Date();
    hace7Dias.setDate(hace7Dias.getDate() - 7);
    const [fechaDesde, setFechaDesde] = useState(hace7Dias.toISOString().split('T')[0]);
    const [fechaHasta, setFechaHasta] = useState(new Date().toISOString().split('T')[0]);
    const [filtroRegistrado, setFiltroRegistrado] = useState('Nuevas');
    const [busquedaTexto, setBusquedaTexto] = useState("");

    const location = useLocation();

    // ==================== SINCRONIZACIÓN BACKGROUND ====================
    const sincronizarBackground = useCallback(async () => {
        try {
            const ahora = new Date();
            const hace7dias = new Date(ahora.getTime() - 7 * 24 * 60 * 60 * 1000);
            const fechaDesdeSync = hace7dias.toISOString().split('T')[0];
            const fechaHastaSync = ahora.toISOString().split('T')[0];

            await axios.post(`${API_URL}/mercadopago/sincronizar`, {
                fecha_desde: fechaDesdeSync,
                fecha_hasta: fechaHastaSync
            });

            const params = new URLSearchParams();
            params.append('fecha_desde', fechaDesdeSync);
            params.append('fecha_hasta', fechaHastaSync);
            params.append('registrado', 'false');

            const res = await axios.get(`${API_URL}/mercadopago/historial?${params.toString()}`);
            const movimientosNuevos = res.data;

            setTransferencias(prev => {
                const idsActuales = new Set(prev.map(t => t.id_mp));
                const realmente_nuevos = movimientosNuevos.filter(t => !idsActuales.has(t.id_mp));

                if (realmente_nuevos.length > 0) {
                    setNuevosIds(realmente_nuevos.map(t => t.id_mp));
                    setTimeout(() => setNuevosIds([]), 2000);
                    console.log(`✅ ${realmente_nuevos.length} nuevo(s) movimiento(s)`);
                    return [...realmente_nuevos, ...prev];
                }

                return prev;
            });

        } catch (error) {
            console.error('Error en sincronización background:', error);
        }
    }, []);

    // ==================== FUNCIONES DE CARGA ====================
    const cargarConfiguracion = () => {
        axios.get(`${API_URL}/configuracion`).then(r => setConfig(r.data)).catch(() => setConfig({}));
    };

    const cargarCajas = () => {
        axios.get(`${API_URL}/cajas/estado`).then(r => {
            const abiertas = r.data.filter(c => c.sesion_id);
            setCajas(abiertas);
            if (abiertas.length > 0 && !cajaDestino) setCajaDestino(abiertas[0].id);
        });
    };

    const cargarInicial = async () => {
        try {
            setCargando(true);
            await axios.post(`${API_URL}/mercadopago/sincronizar`, {
                fecha_desde: fechaDesde,
                fecha_hasta: fechaHasta
            });
            await aplicarFiltros();
        } catch (error) {
            console.error('Error en carga inicial:', error);
        } finally {
            setCargando(false);
        }
    };

    const aplicarFiltros = useCallback(async () => {
        try {
            const params = new URLSearchParams();
            params.append('fecha_desde', fechaDesde);
            params.append('fecha_hasta', fechaHasta);
            if (filtroRegistrado === 'Ingresadas') params.append('registrado', 'true');
            if (filtroRegistrado === 'Nuevas') params.append('registrado', 'false');

            const res = await axios.get(`${API_URL}/mercadopago/historial?${params.toString()}`);
            setTransferencias(res.data);
        } catch (error) {
            console.error('Error aplicando filtros:', error);
        }
    }, [fechaDesde, fechaHasta, filtroRegistrado]);

    const sincronizarManual = async () => {
        try {
            setCargando(true);
            await axios.post(`${API_URL}/mercadopago/sincronizar`, {
                fecha_desde: fechaDesde,
                fecha_hasta: fechaHasta
            });
            await aplicarFiltros();
        } catch (error) {
            console.error('Error en sincronización manual:', error);
        } finally {
            setCargando(false);
        }
    };

    // ==================== EFECTOS ====================
    useEffect(() => {
        cargarCajas();
        cargarConfiguracion();
        cargarInicial();

        const intervalo = (config.mp_auto_refresh_segundos || 30) * 1000;
        const interval = setInterval(sincronizarBackground, intervalo);

        return () => clearInterval(interval);
    }, [config.mp_auto_refresh_segundos, sincronizarBackground]);

    useEffect(() => {
        if (!cargando) aplicarFiltros();
    }, [filtroRegistrado, fechaDesde, fechaHasta, aplicarFiltros, cargando]);

    // Detectar si viene de caja con búsqueda de MP
    useEffect(() => {
        if (location.state && location.state.buscarMP) {
            setBusquedaTexto(location.state.buscarMP);
            setFiltroRegistrado('Todas'); // Cambiar a "Todas" para que sea visible
            window.history.replaceState({}, document.title);
        }
    }, [location]);

    // ==================== ACCIONES ====================
    const registrarEnCaja = async (transferencia) => {
        if (cajas.length === 0) {
            Swal.fire('Error', 'Debe haber al menos una caja abierta', 'error');
            return;
        }

        const opcionesCajas = cajas.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');

        const result = await Swal.fire({
            title: 'Ingresar transferencia',
            html: `
                <div style="text-align:left; padding:10px">
                    <p><strong>Concepto:</strong> ${transferencia.concepto}</p>
                    <p><strong>Cliente:</strong> ${transferencia.cliente_email}</p>
                    <p style="color:#2e7d32; font-size:1.3rem; font-weight:bold; margin:15px 0">Monto: $${transferencia.monto_neto}</p>
                    <label style="display:block; margin-top:15px; margin-bottom:5px; font-weight:bold">Seleccionar Caja:</label>
                    <select id="swal-caja-select" class="swal2-input" style="width:100%; padding:10px">
                        ${opcionesCajas}
                    </select>
                </div>
            `,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Ingresar',
            cancelButtonText: 'Cancelar',
            preConfirm: () => {
                return document.getElementById('swal-caja-select').value;
            }
        });

        if (result.isConfirmed) {
            const cajaSeleccionada = result.value;
            try {
                await axios.post(`${API_URL}/mercadopago/registrar-en-caja`, {
                    id_mp: transferencia.id_mp,
                    monto_neto: transferencia.monto_neto,
                    concepto: transferencia.concepto,
                    cliente_email: transferencia.cliente_email,
                    caja_id: cajaSeleccionada,
                    usuario: usuario.nombre || usuario
                });

                Swal.fire('Ingresado', 'Transferencia ingresada exitosamente', 'success');
                aplicarFiltros();
            } catch (error) {
                Swal.fire('Error', error.response?.data?.error || 'No se pudo ingresar', 'error');
            }
        }
    };

    // ==================== CÁLCULOS ====================
    const transferenciasFiltradas = transferencias.filter(t => {
        if (!busquedaTexto) return true;
        const busqueda = busquedaTexto.toLowerCase();
        return (
            t.concepto.toLowerCase().includes(busqueda) ||
            (t.cliente_email && t.cliente_email.toLowerCase().includes(busqueda)) ||
            t.id_mp.toString().includes(busqueda)
        );
    });
    const hoy = new Date();
    const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;

    const transferenciasHoy = transferencias.filter(t => {
        const fecha = new Date(t.fecha);
        const fechaStr = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
        return fechaStr === hoyStr;
    });

    const totalNetoHoy = transferenciasHoy.reduce((sum, t) => {
        const monto = parseFloat(t.monto_neto) || 0;
        return sum + monto;
    }, 0);

    const nuevas = transferencias.filter(t => !t.registrado_en_caja).length;
    const ingresadas = transferencias.filter(t => t.registrado_en_caja).length;

    return (
        <div className="module-container fade-in">
            <div className="module-header">
                <h1 style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                    Mercado Pago - Transferencias
                </h1>
                <button
                    className="btn-primary"
                    onClick={sincronizarManual}
                    disabled={cargando}
                >
                    {cargando ? '⏳ Sincronizando...' : 'Sincronizar'}
                </button>
            </div>

            {/* Estadísticas rápidas */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px', marginBottom: '20px' }}>
                <div style={{ background: 'linear-gradient(135deg, #868686ff, #000000ff)', color: 'white', padding: '20px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold' }}>${totalNetoHoy.toFixed(2)}</div>
                    <div style={{ opacity: 0.9 }}>Total Hoy</div>
                </div>
                <div style={{ background: 'linear-gradient(135deg, #0d47a1, #0d47a1)', color: 'white', padding: '20px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold' }}>{nuevas}</div>
                    <div style={{ opacity: 0.9 }}>Nuevas</div>
                </div>
                <div style={{ background: 'linear-gradient(135deg, #388e3c, #2e7d32', color: 'white', padding: '20px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold' }}>{ingresadas}</div>
                    <div style={{ opacity: 0.9 }}>Ingresadas</div>
                </div>
            </div>

            {/* Filtros */}
            <div style={{ background: 'white', padding: '20px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #ddd' }}>
                <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div style={{ flex: 1, minWidth: '150px' }}>
                        <label className="form-label">Fecha Desde</label>
                        <input
                            type="date"
                            className="form-input"
                            value={fechaDesde}
                            onChange={(e) => setFechaDesde(e.target.value)}
                        />
                    </div>
                    <div style={{ flex: 1, minWidth: '150px' }}>
                        <label className="form-label">Fecha Hasta</label>
                        <input
                            type="date"
                            className="form-input"
                            value={fechaHasta}
                            onChange={(e) => setFechaHasta(e.target.value)}
                        />
                    </div>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                        <label className="form-label">Buscar (Concepto, Cliente, ID MP)</label>
                        <input
                            type="text"
                            className="form-input"
                            placeholder="Buscar..."
                            value={busquedaTexto}
                            onChange={(e) => setBusquedaTexto(e.target.value)}
                        />
                    </div>
                    <button className="btn-primary" onClick={aplicarFiltros} style={{ height: '38px' }}>
                        Buscar
                    </button>
                </div>

                {/* Filtros de estado */}
                <div className="filter-group" style={{ marginTop: '15px', gap: '8px' }}>
                    <button
                        className={`filter-btn ${filtroRegistrado === 'Todas' ? 'active' : ''}`}
                        onClick={() => setFiltroRegistrado('Todas')}
                        style={{ padding: '6px 12px', fontSize: '0.9rem' }}
                    >
                        Todas
                    </button>
                    <button
                        className={`filter-btn ${filtroRegistrado === 'Nuevas' ? 'active' : ''}`}
                        onClick={() => setFiltroRegistrado('Nuevas')}
                        style={{ background: filtroRegistrado === 'Nuevas' ? '#2f41e4ff' : undefined, padding: '6px 12px', fontSize: '0.9rem' }}
                    >
                        Nuevas
                    </button>
                    <button
                        className={`filter-btn ${filtroRegistrado === 'Ingresadas' ? 'active' : ''}`}
                        onClick={() => setFiltroRegistrado('Ingresadas')}
                        style={{ background: filtroRegistrado === 'Ingresadas' ? '#66bb6a' : undefined, padding: '6px 12px', fontSize: '0.9rem' }}
                    >
                        Ingresadas
                    </button>
                </div>
            </div>

            {/* Tabla de transferencias */}
            {cargando ? (
                <div style={{ textAlign: 'center', padding: '60px', background: 'white', borderRadius: '8px' }}>
                    <div style={{ fontSize: '3rem' }}>⏳</div>
                    <p style={{ color: '#666', marginTop: '10px' }}>Sincronizando con Mercado Pago...</p>
                </div>
            ) : transferenciasFiltradas.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px', background: 'white', borderRadius: '8px' }}>
                    <div style={{ fontSize: '3rem' }}>📭</div>
                    <p style={{ color: '#666', marginTop: '10px', fontSize: '1.2rem' }}>
                        No hay transferencias en el período seleccionado
                    </p>
                </div>
            ) : (
                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>ID MP</th>
                                <th>Fecha/Hora</th>
                                <th>Concepto</th>
                                <th>Cliente</th>
                                <th>Monto</th>
                                <th>Estado</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {transferenciasFiltradas.map(t => {
                                const fecha = new Date(t.fecha);
                                const esNuevo = nuevosIds.includes(t.id_mp);
                                return (
                                    <tr
                                        key={t.id}
                                        style={{
                                            background: t.registrado_en_caja ? '#e8f5e9' : 'white',
                                            animation: esNuevo ? 'fadeInRow 0.5s ease-in' : undefined,
                                            boxShadow: esNuevo ? '0 0 10px rgba(46, 125, 50, 0.3)' : undefined
                                        }}
                                    >
                                        <td style={{ fontFamily: 'monospace', fontSize: '0.85rem', color: '#666' }}>
                                            {t.id_mp}
                                        </td>
                                        <td style={{ fontSize: '0.9rem' }}>
                                            {fecha.toLocaleDateString('es-AR')}
                                            <br />
                                            <small style={{ color: '#666' }}>{fecha.toLocaleTimeString('es-AR')}</small>
                                        </td>
                                        <td>{t.concepto || 'Transferencia MP'}</td>
                                        <td style={{ fontSize: '0.9rem' }}>{t.cliente_nombre || t.cliente_email || 'Sin datos'}</td>
                                        <td style={{ textAlign: 'right', color: '#2e7d32', fontWeight: 'bold', fontSize: '1.2rem' }}>
                                            ${parseFloat(t.monto_neto).toFixed(2)}
                                        </td>
                                        <td style={{ textAlign: 'center' }}>
                                            {t.registrado_en_caja ? (
                                                <span style={{ background: '#66bb6a', color: 'white', padding: '5px 10px', borderRadius: '5px', fontSize: '0.85rem' }}>
                                                    Ingresada
                                                </span>
                                            ) : (
                                                <span style={{ background: '#2c1fe7ff', color: 'white', padding: '5px 10px', borderRadius: '5px', fontSize: '0.85rem' }}>
                                                    Nueva
                                                </span>
                                            )}
                                        </td>
                                        <td style={{ textAlign: 'center' }}>
                                            {!t.registrado_en_caja && cajas.length > 0 ? (
                                                <button
                                                    onClick={() => registrarEnCaja(t)}
                                                    style={{
                                                        background: '#2e7d32',
                                                        color: 'white',
                                                        padding: '8px 15px',
                                                        border: 'none',
                                                        borderRadius: '5px',
                                                        cursor: 'pointer',
                                                        fontWeight: 'bold'
                                                    }}
                                                >
                                                    Ingresar
                                                </button>
                                            ) : null}
                                            {t.registrado_en_caja ? (
                                                <small style={{ color: '#666', display: 'block' }}>
                                                    {t.fecha_registro ? new Date(t.fecha_registro).toLocaleDateString('es-AR') : '-'}
                                                    <br />
                                                    <span style={{ fontSize: '0.75rem' }}>por {t.usuario}</span>
                                                </small>
                                            ) : null}
                                            {!t.registrado_en_caja && cajas.length === 0 && (
                                                <small style={{ color: '#c62828' }}>⚠️ Sin cajas abiertas</small>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Resumen inferior */}
            {transferencias.length > 0 && (
                <div style={{ background: 'white', padding: '20px', borderRadius: '8px', marginTop: '20px', border: '1px solid #ddd' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '15px', textAlign: 'center' }}>
                        <div>
                            <div style={{ fontSize: '0.9rem', color: '#666' }}>Total Transferencias</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#333' }}>{transferencias.length}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '0.9rem', color: '#666' }}>Monto Total Hoy</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#2e7d32' }}>${totalNetoHoy.toFixed(2)}</div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};







// ==========================================
//           HISTORIAL UNIFICADO
// ==========================================
const HistorialUnificado = () => {
    const [tipoVista, setTipoVista] = useState('factura');
    const [lista, setLista] = useState([]);
    const [busqueda, setBusqueda] = useState("");
    const [clientes, setClientes] = useState([]);
    const [config, setConfig] = useState({});
    const navigate = useNavigate();

    const [fechaDesde, setFechaDesde] = useState("");
    const [fechaHasta, setFechaHasta] = useState("");
    const [soloNoAprobados, setSoloNoAprobados] = useState(false);

    const [verDetalle, setVerDetalle] = useState(null);
    const [itemsDetalle, setItemsDetalle] = useState([]);
    const [mostrarPrecioReal, setMostrarPrecioReal] = useState(false); // Toggle para ver precio real sin IVA

    useEffect(() => {
        axios.get(`${API_URL}/historial?tipo=${tipoVista}`).then(res => setLista(res.data));
        axios.get(`${API_URL}/clientes`).then(r => setClientes(r.data));
        axios.get(`${API_URL}/configuracion`).then(r => setConfig(r.data));
    }, [tipoVista]);

    const abrirModalDetalle = (item) => {
        setVerDetalle(item);
        axios.get(`${API_URL}/ventas/${item.id}/detalle`).then(res => setItemsDetalle(res.data)).catch(console.error);
    };

    const convertirEnVenta = (presupuesto, e) => {
        if (e) e.stopPropagation();
        axios.get(`${API_URL}/ventas/${presupuesto.id}/detalle`)
            .then(res => {
                const itemsParaCarrito = res.data.map(d => ({
                    id: d.producto_id,
                    descripcion: d.descripcion,
                    precio: parseFloat(d.precio_unitario),
                    cantidad: d.cantidad,
                    es_manual: !d.producto_id
                }));
                navigate('/ventas/nueva', { state: { clienteId: presupuesto.cliente_id, items: itemsParaCarrito } });
            });
    };

    const listaFiltrada = lista.filter(item => {
        const texto = busqueda.toLowerCase();
        const nroString = item.nro_comprobante.toString().padStart(8, '0');
        const matchTexto = formatNombre({ nombre: item.cliente_nombre, apellido: item.cliente_apellido }).toLowerCase().includes(texto) || nroString.includes(texto);

        let matchFecha = true;
        const fechaItem = item.fecha_emision.split('T')[0];
        if (fechaDesde && fechaItem < fechaDesde) matchFecha = false;
        if (fechaHasta && fechaItem > fechaHasta) matchFecha = false;

        let matchAprobado = true;
        if (soloNoAprobados && tipoVista === 'factura') if (item.cae) matchAprobado = false;

        return matchTexto && matchFecha && matchAprobado;
    });

    const abrirPdf = (ruta, e) => { if (e) e.stopPropagation(); window.open(`${API_URL}/docs/${ruta}`, '_blank'); };
    const abrirUbicacion = (ruta, e) => { if (e) e.stopPropagation(); axios.post(`${API_URL}/abrir-ubicacion`, { ruta }); };

    return (
        <div>
            <div className="module-header">
                <h1>Historial de Comprobantes</h1>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button className={`btn-primary ${tipoVista !== 'factura' && 'btn-cancel'}`} onClick={() => setTipoVista('factura')}>FACTURAS</button>
                    <button className={`btn-primary ${tipoVista !== 'presupuesto' && 'btn-cancel'}`} onClick={() => setTipoVista('presupuesto')}>PRESUPUESTOS</button>
                </div>
            </div>

            <div style={{ background: 'white', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #ddd' }}>
                <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: 2 }}><label className="form-label">Buscar (Cliente / Nro)</label><input className="form-input" placeholder="..." value={busqueda} onChange={e => setBusqueda(e.target.value)} /></div>
                    <div style={{ flex: 1 }}><label className="form-label">Desde</label><input type="date" className="form-input" value={fechaDesde} onChange={e => setFechaDesde(e.target.value)} /></div>
                    <div style={{ flex: 1 }}><label className="form-label">Hasta</label><input type="date" className="form-input" value={fechaHasta} onChange={e => setFechaHasta(e.target.value)} /></div>
                </div>
                {tipoVista === 'factura' && (<div style={{ marginTop: '15px', display: 'flex', alignItems: 'center' }}><label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', color: '#d32f2f', fontWeight: 'bold' }}><input type="checkbox" checked={soloNoAprobados} onChange={e => setSoloNoAprobados(e.target.checked)} style={{ width: '18px', height: '18px', marginRight: '8px' }} /> Ver solo Facturas NO Aprobadas</label></div>)}
            </div>

            <div className="table-container">
                <table>
                    <thead><tr><th style={{ width: '10%' }}>Nro</th><th style={{ width: '11%' }}>Fecha</th><th style={{ width: '18%' }}>Cliente</th><th style={{ width: '11%' }}>Total</th><th style={{ width: '13%' }}>Estado</th><th style={{ width: '10%' }}>Usuario</th><th style={{ width: '27%' }}>Acciones</th></tr></thead>
                    <tbody>
                        {listaFiltrada.map(item => (
                            <tr key={item.id} onClick={() => abrirModalDetalle(item)} style={{ cursor: 'pointer' }}>
                                <td style={{ fontWeight: 'bold', color: '#0d47a1' }}>#{item.nro_comprobante.toString().padStart(8, '0')}</td>
                                <td>{new Date(item.fecha_emision).toLocaleDateString()}</td>
                                <td style={{ fontWeight: 'bold' }}>{formatNombre({ nombre: item.cliente_nombre, apellido: item.cliente_apellido })}</td>
                                <td style={{ color: '#2e7d32', fontWeight: 'bold' }}>${item.importe_total}</td>
                                <td>{tipoVista === 'factura' ? (item.cae ? <span style={{ background: '#e8f5e9', color: 'green', padding: '3px 8px', borderRadius: '10px', fontSize: '0.8rem' }}>APROBADO</span> : <span style={{ background: '#ffebee', color: 'red', padding: '3px 8px', borderRadius: '10px', fontSize: '0.8rem' }}>PENDIENTE</span>) : <span style={{ color: '#666' }}>Presupuesto</span>}</td>
                                <td style={{ fontSize: '0.8rem', color: '#666' }}>{item.usuario}</td>
                                <td style={{ textAlign: 'center' }}>
                                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center', justifyContent: 'center', flexWrap: 'nowrap' }}>
                                        <button className="action-btn" title="Ver PDF" onClick={(e) => abrirPdf(item.ruta_pdf, e)} style={{ color: '#d32f2f' }}><FaFilePdf /></button>
                                        <button className="action-btn" title="Abrir Carpeta" onClick={(e) => abrirUbicacion(item.ruta_pdf, e)} style={{ color: '#f57c00' }}><FaFolderOpen /></button>
                                        {(() => {
                                            const cliente = clientes.find(c => c.id === item.cliente_id);
                                            const tieneWhatsApp = cliente && cliente.celular;
                                            return tieneWhatsApp ? (
                                                <button
                                                    className="action-btn"
                                                    title="Enviar por WhatsApp"
                                                    style={{ color: '#25d366' }}
                                                    onClick={(e) => {
                                                        e.stopPropagation(); // Evitar que se abra el modal de detalle al hacer clic

                                                        // CORRECCIÓN: Usar datos del 'item' del historial
                                                        const montoFinal = item.importe_total || '0.00';
                                                        const esPresupuestoItem = item.es_presupuesto === 1;

                                                        // Construir nombre del cliente
                                                        const nombreCliente = cliente
                                                            ? (cliente.nombre + (cliente.apellido ? ' ' + cliente.apellido : ''))
                                                            : (item.cliente_nombre + (item.cliente_apellido ? ' ' + item.cliente_apellido : ''));

                                                        const mensaje = esPresupuestoItem
                                                            ? WhatsAppUtils.mensajes.presupuestoEnviado(
                                                                nombreCliente,
                                                                item.nro_comprobante.toString().padStart(8, '0'),
                                                                montoFinal,
                                                                config,
                                                                item.drive_link,
                                                                new Date(item.fecha_emision).toLocaleDateString('es-AR')
                                                            )
                                                            : WhatsAppUtils.mensajes.facturaEnviada(
                                                                nombreCliente,
                                                                item.nro_comprobante.toString().padStart(8, '0'),
                                                                montoFinal,
                                                                config,
                                                                item.drive_link,
                                                                new Date(item.fecha_emision).toLocaleDateString('es-AR')
                                                            );
                                                        WhatsAppUtils.abrirChat(cliente.celular, mensaje);
                                                    }}
                                                >
                                                    <FaWhatsapp />
                                                </button>
                                            ) : null;
                                        })()}
                                        {tipoVista === 'presupuesto' && (<button className="btn-primary" style={{ padding: '5px 8px', fontSize: '0.7rem', display: 'inline-flex' }} onClick={(e) => convertirEnVenta(item, e)}>Facturar</button>)}
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {listaFiltrada.length === 0 && <tr><td colSpan="7" style={{ textAlign: 'center', padding: '20px', color: '#999' }}>No se encontraron resultados.</td></tr>}
                    </tbody>
                </table>
            </div>

            {verDetalle && (
                <div className="modal-overlay"><div className="modal-content" style={{ maxWidth: '700px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: '10px', marginBottom: '15px' }}>
                        <h2 style={{ color: '#0d47a1', margin: 0 }}>{verDetalle.es_presupuesto ? 'Presupuesto' : 'Factura'} #{verDetalle.nro_comprobante.toString().padStart(8, '0')}</h2>
                        <button onClick={() => setVerDetalle(null)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
                    </div>
                    <div style={{ marginBottom: '20px', background: '#f9f9f9', padding: '15px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between' }}>
                        <div><strong>Cliente:</strong> {formatNombre({ nombre: verDetalle.cliente_nombre, apellido: verDetalle.cliente_apellido })} <br /><strong>Fecha:</strong> {new Date(verDetalle.fecha_emision).toLocaleString()}</div>
                        <div style={{ textAlign: 'right' }}><strong>Total:</strong> <span style={{ fontSize: '1.2rem', color: '#2e7d32' }}>${verDetalle.importe_total}</span> <br /><small>Usuario: {verDetalle.usuario}</small></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <h4 style={{ margin: 0 }}>Ítems</h4>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ fontSize: '0.9rem', color: '#666' }}>{mostrarPrecioReal ? 'Ver Precio Real' : 'Ver Precio Final'}</span>
                            <label style={{ position: 'relative', display: 'inline-block', width: '46px', height: '24px' }}>
                                <input
                                    type="checkbox"
                                    checked={mostrarPrecioReal}
                                    onChange={e => setMostrarPrecioReal(e.target.checked)}
                                    style={{ opacity: 0, width: 0, height: 0 }}
                                />
                                <span style={{
                                    position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                                    backgroundColor: mostrarPrecioReal ? '#2196F3' : '#ccc', transition: '.4s', borderRadius: '34px'
                                }}></span>
                                <span style={{
                                    position: 'absolute', content: '""', height: '18px', width: '18px', left: '3px', bottom: '3px',
                                    backgroundColor: 'white', transition: '.4s', borderRadius: '50%',
                                    transform: mostrarPrecioReal ? 'translateX(22px)' : 'translateX(0)',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                                }}></span>
                            </label>
                        </div>
                    </div>
                    <div className="table-container" style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #eee' }}>
                        <table>
                            <thead>
                                <tr>
                                    <th>Cant.</th>
                                    <th>Descripción</th>
                                    <th>Unitario {mostrarPrecioReal ? '(Neto)' : '(Final)'}</th>
                                    <th>Subtotal</th>
                                </tr>
                            </thead>
                            <tbody>
                                {itemsDetalle.map((d, i) => {
                                    // 1. Determinar la Tasa Real utilizada
                                    const alicuotaIVA = parseFloat(d.alicuota_iva !== undefined ? d.alicuota_iva : (d.alicuota !== undefined ? d.alicuota : 0));
                                    const alicuotaUtilizada = parseFloat(d.alicuota_utilizada || 0);
                                    let tasa = 0;
                                    let etiquetaImpuesto = "";

                                    if (d.modo_calculo === 'impuesto_propio') {
                                        tasa = alicuotaUtilizada;
                                        etiquetaImpuesto = `Propio ${tasa}%`;
                                    } else if (d.modo_calculo === 'manual') {
                                        tasa = 0; // Manual no tiene impuesto implícito removible usualmente, o es base = final
                                        etiquetaImpuesto = "Manual";
                                    } else {
                                        // 'iva_real' o registros antiguos (default)
                                        // Si es registro nuevo (alicuotaUtilizada > 0), usarla. Si es viejo (0), usar alicuotaIVA.
                                        tasa = Math.abs(alicuotaUtilizada) > 0.01 ? alicuotaUtilizada : alicuotaIVA;
                                        etiquetaImpuesto = `IVA ${tasa}%`;
                                    }

                                    const precioUnitario = parseFloat(d.precio_unitario) || 0;

                                    // Cálculo: Precio Final / (1 + Tasa/100)
                                    const unitarioMostrar = mostrarPrecioReal
                                        ? (precioUnitario / (1 + tasa / 100))
                                        : precioUnitario;

                                    const subtotalMostrar = unitarioMostrar * (d.cantidad || 1);

                                    return (
                                        <tr key={i}>
                                            <td>{d.cantidad}</td>
                                            <td>
                                                {d.descripcion}
                                                {mostrarPrecioReal && tasa > 0 && (
                                                    <span style={{ fontSize: '0.75em', color: '#666', marginLeft: '5px', background: '#eee', padding: '2px 5px', borderRadius: '4px' }}>
                                                        ({etiquetaImpuesto})
                                                    </span>
                                                )}
                                            </td>
                                            <td>${unitarioMostrar.toFixed(2)}</td>
                                            <td>${subtotalMostrar.toFixed(2)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div className="modal-actions" style={{ justifyContent: 'space-between', marginTop: '20px' }}>
                        {verDetalle.es_presupuesto ? (<button className="btn-primary" style={{ background: '#f57c00' }} onClick={() => convertirEnVenta(verDetalle)}><FaCheckCircle style={{ marginRight: '5px' }} /> Usar para Facturar</button>) : <div></div>}
                        <div style={{ display: 'flex', gap: '10px' }}><button className="btn-primary" onClick={() => abrirPdf(verDetalle.ruta_pdf)}>Ver PDF</button><button className="btn-cancel" onClick={() => setVerDetalle(null)}>Cerrar</button></div>
                    </div>
                </div></div>
            )}
        </div>
    );
};
// ==========================================
//          3. PRODUCTOS 
// ==========================================
const Productos = ({ usuario }) => {
    const [lista, setLista] = useState([]);
    const [modal, setModal] = useState(false);
    const [busqueda, setBusqueda] = useState("");
    const [filtroCategoria, setFiltroCategoria] = useState('Todas');

    const [form, setForm] = useState({
        id: null, codigo: '', nombre: '', categoria: '', precio: '', costo: '',
        stock_actual: 0, stock_minimo: 0, marca: '', modelo: '', es_insumo: false,
        descripcion: '', unidad: 'Unidad', tamano_area: '', max_lineas: '', ancho_fijo: '',
        alicuota_iva: 21.00
    });
    const [usarCodigoManual, setUsarCodigoManual] = useState(false);

    const location = useLocation();

    useEffect(() => { cargarTodo(); }, []);

    const cargarTodo = () => axios.get(`${API_URL}/productos`).then(r => setLista(r.data));

    // --- FUNCIÓN ABRIR MODAL 
    const abrirModal = (p = null) => {
        if (p) {
            setForm({
                ...p,
                marca: p.marca || '', modelo: p.modelo || '',
                es_insumo: p.es_insumo === 1,
                descripcion: p.descripcion || '',
                unidad: p.unidad || 'Unidad',
                tamano_area: p.tamano_area || '',
                max_lineas: p.max_lineas || '',
                ancho_fijo: p.ancho_fijo || '',
                alicuota_iva: p.alicuota_iva || 21.00
            });
            setUsarCodigoManual(true);
        } else {
            setForm({
                id: null, codigo: '', nombre: '', categoria: 'Gráfica', precio: '', costo: '',
                stock_actual: 0, stock_minimo: 5, marca: '', modelo: '', es_insumo: false,
                descripcion: '', unidad: 'Unidad', tamano_area: '', max_lineas: '', ancho_fijo: '',
                alicuota_iva: 21.00
            });
            setUsarCodigoManual(false);
        }
        setModal(true);
    };

    // --- LOGICA APERTURA AUTOMATICA 
    useEffect(() => {
        if (lista.length > 0 && location.state && location.state.productoEditar) {
            const prodId = location.state.productoEditar.id;

            const prodEncontrado = lista.find(p => p.id === prodId);

            if (prodEncontrado) {
                console.log("📂 Abriendo automáticamente producto:", prodEncontrado.nombre);
                abrirModal(prodEncontrado);

                window.history.replaceState({}, document.title);
            }
        }
    }, [lista, location]);

    const generarCodigoSello = () => {
        if (form.categoria === 'Sellos' && form.marca && form.modelo) {
            return `${form.marca.toUpperCase()}-${form.modelo.toUpperCase()}`.replace(/\s+/g, '');
        }
        return form.codigo;
    };

    const guardar = (e) => {
        e.preventDefault();
        const url = form.id ? `${API_URL}/productos/${form.id}` : `${API_URL}/productos`;
        const method = form.id ? 'put' : 'post';

        let codigoFinal = (form.id || usarCodigoManual) ? form.codigo : '';
        let nombreFinal = form.nombre;

        if (form.categoria === 'Sellos' && !form.es_insumo && form.marca && form.modelo) {
            if (!usarCodigoManual) codigoFinal = generarCodigoSello();
            nombreFinal = `${form.marca} ${form.modelo}`;
        }

        const data = { ...form, nombre: nombreFinal, codigo: codigoFinal, usuario: usuario.nombre };
        if (form.categoria === 'Sellos' && !form.es_insumo) data.unidad = 'Unidad';

        axios[method](url, data).then(() => {
            setTimeout(() => {
                Swal.fire({
                    icon: 'success',
                    title: 'Producto Guardado',
                    showConfirmButton: false,
                    timer: 1500
                });
                cargarTodo();
                setModal(false);
            }, 100);
        }).catch(err => {
            setTimeout(() => Swal.fire('Error', err.message, 'error'), 100);
        });
    };

    const borrar = async (id) => {
        const result = await Swal.fire({
            title: '¿Borrar producto?',
            text: "Esta acción no se puede deshacer.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: 'Sí, borrar',
            cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
            axios.delete(`${API_URL}/productos/${id}`).then(() => {
                cargarTodo();
                Swal.fire('Eliminado', 'El producto ha sido eliminado.', 'success');
            });
        }
    };

    const listaFiltrada = lista.filter(p => {
        const term = busqueda.toLowerCase();
        const matchBusqueda = p.nombre.toLowerCase().includes(term) || (p.codigo && p.codigo.toLowerCase().includes(term));
        const matchCat = filtroCategoria === 'Todas' || p.categoria === filtroCategoria;
        return matchBusqueda && matchCat;
    });

    const SelectorUnidad = ({ opciones }) => (
        <div className="form-group">
            <label className="form-label">Unidad de Venta y Cálculo</label>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {opciones.map(u => (
                    <button key={u} type="button"
                        onClick={() => setForm({ ...form, unidad: u })}
                        style={{
                            padding: '8px 12px', border: '1px solid #ccc', borderRadius: '5px', cursor: 'pointer',
                            background: form.unidad === u ? '#0d47a1' : 'white',
                            color: form.unidad === u ? 'white' : '#333',
                            fontWeight: form.unidad === u ? 'bold' : 'normal',
                            fontSize: '0.9rem'
                        }}
                    >
                        {u}
                    </button>
                ))}
            </div>
        </div>
    );

    return (
        <div>
            <div className="module-header"><h1>Inventario</h1><button className="btn-primary" onClick={() => abrirModal(null)}><FaPlus /> Nuevo</button></div>

            <div className="filter-group">
                <button className={`filter-btn ${filtroCategoria === 'Todas' ? 'active' : ''}`} onClick={() => setFiltroCategoria('Todas')}>Todos</button>
                <button className={`filter-btn ${filtroCategoria === 'Gráfica' ? 'active' : ''}`} onClick={() => setFiltroCategoria('Gráfica')}>Gráfica</button>
                <button className={`filter-btn ${filtroCategoria === 'Librería' ? 'active' : ''}`} onClick={() => setFiltroCategoria('Librería')}>Librería</button>
                <button className={`filter-btn ${filtroCategoria === 'Sellos' ? 'active' : ''}`} onClick={() => setFiltroCategoria('Sellos')}>Sellos</button>
            </div>

            <div style={{ marginBottom: '20px', background: 'white', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', display: 'flex', alignItems: 'center' }}>
                <FaSearch style={{ color: '#aaa', margin: '10px' }} />
                <input type="text" placeholder="Buscar por Nombre o Código..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} style={{ border: 'none', width: '100%', outline: 'none', fontSize: '1rem' }} />
            </div>

            <div className="table-container">
                <table>
                    <thead><tr><th>Cód</th><th>Nombre</th><th>Categoría</th><th>Precio</th><th>IVA</th><th>Stock</th><th>Acción</th></tr></thead>
                    <tbody>
                        {listaFiltrada.map(p => (
                            <tr key={p.id} onClick={() => abrirModal(p)} style={{ cursor: 'pointer' }}>
                                <td><span style={{ background: '#eee', padding: '2px 6px', borderRadius: '4px', fontSize: '0.8rem' }}>{p.codigo}</span></td>
                                <td style={{ fontWeight: 'bold' }}>{p.nombre} {p.marca ? `(${p.marca} ${p.modelo})` : ''}</td>
                                <td>{p.categoria}</td>
                                <td style={{ color: '#2e7d32', fontWeight: 'bold' }}>${p.precio} <small style={{ color: '#999', fontWeight: 'normal' }}>/{p.unidad}</small></td>
                                <td>
                                    <span style={{
                                        background: p.alicuota_iva === 0 ? '#f5f5f5' : p.alicuota_iva === 10.5 ? '#e3f2fd' : '#e8f5e9',
                                        color: p.alicuota_iva === 0 ? '#666' : p.alicuota_iva === 10.5 ? '#1565c0' : '#2e7d32',
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        fontSize: '0.75rem',
                                        fontWeight: 'bold'
                                    }}>
                                        {p.alicuota_iva === 0 ? 'Exento' : `${p.alicuota_iva}%`}
                                    </span>
                                </td>
                                <td>{p.categoria === 'Gráfica' ? '∞' : (p.stock_actual <= p.stock_minimo ? <span style={{ color: 'red', fontWeight: 'bold' }}>{p.stock_actual} (Bajo)</span> : p.stock_actual)}</td>
                                <td><button className="action-btn" onClick={(e) => { e.stopPropagation(); borrar(p.id) }} style={{ color: '#d32f2f' }}><FaTrash /></button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {modal && (
                <div className="modal-overlay"><div className="modal-content" style={{ maxWidth: '600px' }}>
                    <h2 style={{ borderBottom: '1px solid #eee', paddingBottom: '10px' }}>{form.id ? 'Editar' : 'Nuevo'} Producto</h2>
                    <form onSubmit={guardar}>
                        <div className="form-group">
                            <label className="form-label">Categoría Principal</label>
                            <select className="form-input" value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })}>
                                <option value="Gráfica">Gráfica</option>
                                <option value="Librería">Librería</option>
                                <option value="Sellos">Sellos</option>
                            </select>
                        </div>

                        {/* CASO 1: GRÁFICA */}
                        {form.categoria === 'Gráfica' && (
                            <>
                                <div className="form-group"><label className="form-label">Nombre del Material / Producto</label><input className="form-input" required value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} /></div>
                                <div className="form-group"><label className="form-label">Descripción</label><textarea className="form-textarea" value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })}></textarea></div>
                                <SelectorUnidad opciones={['Unidad', 'm2', 'm Lineal', 'm2 Ancho Fijo']} />

                                {form.unidad === 'm2 Ancho Fijo' && (
                                    <div className="form-group" style={{ background: '#fff3e0', padding: '10px', borderRadius: '5px' }}>
                                        <label className="form-label" style={{ color: '#e65100' }}>Ancho del Rollo (metros)</label>
                                        <input type="number" className="form-input" value={form.ancho_fijo} onChange={e => setForm({ ...form, ancho_fijo: e.target.value })} placeholder="Ej: 1.50" />
                                        <small style={{ color: '#e65100' }}>El sistema cobrará el desperdicio del ancho total.</small>
                                    </div>
                                )}

                                <div className="row">
                                    <div className="col"><label className="form-label">Precio Venta ($)</label><input type="number" className="form-input" required value={form.precio} onChange={e => setForm({ ...form, precio: e.target.value })} /></div>
                                    <div className="col">
                                        <label className="form-label">Alícuota IVA (%)</label>
                                        <select className="form-input" value={form.alicuota_iva} onChange={e => setForm({ ...form, alicuota_iva: parseFloat(e.target.value) })}>
                                            <option value="0">0% (Exento)</option>
                                            <option value="10.5">10.5%</option>
                                            <option value="21">21%</option>
                                        </select>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* CASO 2: LIBRERÍA */}
                        {form.categoria === 'Librería' && (
                            <>
                                <div className="form-group"><label className="form-label">Nombre del Producto</label><input className="form-input" required value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} /></div>
                                <div className="form-group"><label className="form-label">Descripción</label><textarea className="form-textarea" value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })}></textarea></div>
                                <SelectorUnidad opciones={['Unidad', 'Caja']} />
                                <div className="row">
                                    <div className="col"><label className="form-label">Precio Venta ($)</label><input type="number" className="form-input" required value={form.precio} onChange={e => setForm({ ...form, precio: e.target.value })} /></div>
                                    <div className="col">
                                        <label className="form-label">Alícuota IVA (%)</label>
                                        <select className="form-input" value={form.alicuota_iva} onChange={e => setForm({ ...form, alicuota_iva: parseFloat(e.target.value) })}>
                                            <option value="0">0% (Exento)</option>
                                            <option value="10.5">10.5%</option>
                                            <option value="21">21%</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="row">
                                    <div className="col"><label className="form-label">Stock Actual</label><input type="number" className="form-input" value={form.stock_actual} onChange={e => setForm({ ...form, stock_actual: e.target.value })} /></div>
                                    <div className="col"><label className="form-label">Mínimo</label><input type="number" className="form-input" value={form.stock_minimo} onChange={e => setForm({ ...form, stock_minimo: e.target.value })} /></div>
                                </div>
                            </>
                        )}

                        {/* CASO 3: SELLOS */}
                        {form.categoria === 'Sellos' && (
                            <div style={{ background: '#e3f2fd', padding: '15px', borderRadius: '8px', marginBottom: '15px' }}>
                                <div className="form-group"><label className="form-label" style={{ color: '#0d47a1' }}>Tipo de Item:</label><div style={{ display: 'flex', gap: '20px' }}><label><input type="radio" checked={!form.es_insumo} onChange={() => setForm({ ...form, es_insumo: false, unidad: 'Unidad' })} /> Sello Automático</label><label><input type="radio" checked={form.es_insumo} onChange={() => setForm({ ...form, es_insumo: true })} /> Insumo</label></div></div>

                                {!form.es_insumo ? (
                                    <>
                                        <div className="row">
                                            <div className="col"><label className="form-label">Marca</label><input className="form-input" value={form.marca} onChange={e => setForm({ ...form, marca: e.target.value })} placeholder="Ej: Shiny" /></div>
                                            <div className="col"><label className="form-label">Modelo</label><input className="form-input" value={form.modelo} onChange={e => setForm({ ...form, modelo: e.target.value })} placeholder="Ej: S-842" /></div>
                                        </div>
                                        <div className="row" style={{ marginTop: '10px' }}>
                                            <div className="col"><label className="form-label">Área (mm)</label><input className="form-input" value={form.tamano_area} onChange={e => setForm({ ...form, tamano_area: e.target.value })} placeholder="Ej: 38x14" /></div>
                                            <div className="col"><label className="form-label">Máx Líneas</label><input type="number" className="form-input" value={form.max_lineas} onChange={e => setForm({ ...form, max_lineas: e.target.value })} /></div>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="form-group"><label className="form-label">Nombre del Insumo</label><input className="form-input" required value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} /></div>
                                        <SelectorUnidad opciones={['Unidad', 'Caja']} />
                                    </>
                                )}

                                <div className="row" style={{ marginTop: '15px', borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: '15px' }}>
                                    <div className="col"><label className="form-label">Precio Venta ($)</label><input type="number" className="form-input" required value={form.precio} onChange={e => setForm({ ...form, precio: e.target.value })} /></div>
                                    <div className="col">
                                        <label className="form-label">Alícuota IVA (%)</label>
                                        <select className="form-input" value={form.alicuota_iva} onChange={e => setForm({ ...form, alicuota_iva: parseFloat(e.target.value) })}>
                                            <option value="0">0% (Exento)</option>
                                            <option value="10.5">10.5%</option>
                                            <option value="21">21%</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="row">
                                    <div className="col"><label className="form-label">Stock Actual</label><input type="number" className="form-input" value={form.stock_actual} onChange={e => setForm({ ...form, stock_actual: e.target.value })} /></div>
                                    <div className="col"><label className="form-label">Mínimo</label><input type="number" className="form-input" value={form.stock_minimo} onChange={e => setForm({ ...form, stock_minimo: e.target.value })} /></div>
                                </div>
                            </div>
                        )}

                        <div className="modal-actions"><button type="button" onClick={() => setModal(false)} className="btn-cancel">Cancelar</button><button type="submit" className="btn-primary">Guardar</button></div>
                    </form>
                </div></div>
            )}
        </div>
    );
};



// ==========================================
//          5. ORDENES 
// ==========================================
const Ordenes = ({ usuario }) => {
    const [activeTab, setActiveTab] = useState('Grafica');
    const [lista, setLista] = useState([]);
    const [clientesBD, setClientesBD] = useState([]);

    const [productosSellos, setProductosSellos] = useState([]);
    const [productosGenerales, setProductosGenerales] = useState([]);
    const [config, setConfig] = useState({});

    const [busqueda, setBusqueda] = useState("");
    const [filtroEstado, setFiltroEstado] = useState('Todos');
    const [fechaDesde, setFechaDesde] = useState("");
    const [fechaHasta, setFechaHasta] = useState("");
    const [filtroTipoFecha, setFiltroTipoFecha] = useState('ingreso');

    const [filtroSoloUrgentes, setFiltroSoloUrgentes] = useState(false);

    const [showModal, setShowModal] = useState(false);
    const [modoEdicion, setModoEdicion] = useState(false);
    const [idEdicion, setIdEdicion] = useState(null);
    const [modalAnular, setModalAnular] = useState(null);

    const [activeModalTab, setActiveModalTab] = useState('general');
    const [busquedaCliente, setBusquedaCliente] = useState("");
    const [showClienteResults, setShowClienteResults] = useState(false);
    const [busquedaProducto, setBusquedaProducto] = useState("");

    const [formOrden, setFormOrden] = useState({
        clienteId: '', clienteNombre: '',
        fechaIngreso: '',
        fechaEntrega: '', montoTotal: '', sena: '',
        trabajoTitulo: '', descripcion: '', ubicacionDatos: '',
        esUrgente: false, cobrarUrgencia: true,
        tipo_orden: 'Grafica', estado: 'Pendiente',
        creadoPor: ''
    });

    const [sellosList, setSellosList] = useState([]);
    const [trabajosList, setTrabajosList] = useState([]);

    const [adicionalesList, setAdicionalesList] = useState([]);
    const [busquedaAdicional, setBusquedaAdicional] = useState("");
    const [manualAdicionalDesc, setManualAdicionalDesc] = useState("");
    const [manualAdicionalPrecio, setManualAdicionalPrecio] = useState("");

    // Estados para modal de pago
    const [modalPagoOrden, setModalPagoOrden] = useState(null);
    const [montoPagoOrden, setMontoPagoOrden] = useState("");
    const [metodoPagoOrden, setMetodoPagoOrden] = useState("Efectivo");
    const [cajasPagoOrden, setCajasPagoOrden] = useState([]);
    const [cajaSeleccionadaPago, setCajaSeleccionadaPago] = useState("");

    const [ordenPendiente, setOrdenPendiente] = useState(null);
    const location = useLocation();

    useEffect(() => { cargarDatos(); }, []);

    const cargarDatos = () => {
        axios.get(`${API_URL}/ordenes`).then(r => setLista(r.data));
        axios.get(`${API_URL}/clientes`).then(r => setClientesBD(r.data));
        axios.get(`${API_URL}/productos`).then(r => {
            setProductosSellos(r.data.filter(p => p.categoria === 'Sellos'));
            setProductosGenerales(r.data.filter(p => p.categoria !== 'Sellos'));
        });
        axios.get(`${API_URL}/configuracion`).then(r => setConfig(r.data));
    };

    useEffect(() => {
        if (location.state && location.state.ordenParaEditar) {
            setOrdenPendiente(location.state.ordenParaEditar);
            window.history.replaceState({}, document.title);
        }
        // Detectar si viene de caja con ordenId
        if (location.state && location.state.ordenId) {
            const ordenId = location.state.ordenId;
            axios.get(`${API_URL}/ordenes`).then(r => {
                const orden = r.data.find(o => o.id === ordenId);
                if (orden) {
                    setOrdenPendiente(orden);
                }
            });
            window.history.replaceState({}, document.title);
        }
    }, [location]);

    useEffect(() => {
        if (ordenPendiente && (productosGenerales.length > 0 || productosSellos.length > 0) && clientesBD.length > 0) {
            abrirEditar(ordenPendiente);
            setOrdenPendiente(null);
        }
    }, [ordenPendiente, productosGenerales, productosSellos, clientesBD]);

    const getBgColor = (est) => {
        switch (est) { case 'Pendiente': return '#e53935'; case 'En Proceso': return '#fb8c00'; case 'Terminado': return '#43a047'; case 'Entregado': return '#1e88e5'; case 'Anulado': return '#212121'; default: return '#757575'; }
    };

    const handleEstadoChangeModal = async (e) => {
        const nuevoEstado = e.target.value;
        setFormOrden(prev => ({ ...prev, estado: nuevoEstado }));
        if (modoEdicion) {
            try {
                await axios.put(`${API_URL}/ordenes/${idEdicion}/estado`, { estado: nuevoEstado, usuario_estado: usuario.nombre });
                cargarDatos();
            } catch (error) { alert("Error al actualizar estado: " + error.message); }
        }
    };

    const calcularFechaEntregaSello = (esUrgente) => {
        if (esUrgente) return "";
        const diasSemana = { 'Domingo': 0, 'Lunes': 1, 'Martes': 2, 'Miércoles': 3, 'Jueves': 4, 'Viernes': 5, 'Sábado': 6 };
        const diaObjetivo = diasSemana[config.dia_entrega_sellos || 'Viernes'];
        const hoy = new Date();
        let diasFaltantes = diaObjetivo - hoy.getDay();
        if (diasFaltantes <= 0) diasFaltantes += 7;
        const fechaDestino = new Date(hoy);
        fechaDestino.setDate(hoy.getDate() + diasFaltantes);
        return fechaDestino.toISOString().substring(0, 10);
    };

    const handleUrgenciaChange = () => {
        const nuevoUrgente = !formOrden.esUrgente;
        let nuevaFecha = formOrden.fechaEntrega;
        let cobrar = formOrden.cobrarUrgencia;

        if (formOrden.tipo_orden === 'Sello') {
            if (!nuevoUrgente) { nuevaFecha = calcularFechaEntregaSello(nuevoUrgente); cobrar = false; }
            else { nuevaFecha = ""; cobrar = true; }
        } else {
            if (nuevoUrgente) cobrar = true; else cobrar = false;
        }

        setFormOrden(prev => ({ ...prev, esUrgente: nuevoUrgente, fechaEntrega: nuevaFecha, cobrarUrgencia: cobrar }));
        setTimeout(() => recalcularTotal(null, null, null, nuevoUrgente, cobrar), 0);
    };

    const agregarItem = () => {
        const nuevoId = Date.now();
        if (formOrden.tipo_orden === 'Sello') {
            const nuevo = { id: nuevoId, modeloId: '', nombreModelo: '', precio: 0, contenido: '', fuente: '', conRecuadro: false };
            const lista = [...sellosList, nuevo];
            setSellosList(lista);
            setActiveModalTab(lista.length - 1);
            recalcularTotal(lista, null, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        } else {
            const nuevo = {
                id: nuevoId, productoId: '', nombreProducto: '', precio: 0, precioBase: 0, unidad: 'Unidad',
                detalle: '', ruta: '', anchoFijoProd: 0,
                medidas: [{ id: Date.now(), ancho: 0, alto: 0, cantidad: 1, esCm: true, detalle: '' }]
            };
            const lista = [...trabajosList, nuevo];
            setTrabajosList(lista);
            setActiveModalTab(lista.length - 1);
            recalcularTotal(null, lista, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        }
    };

    const quitarItem = async (index, e) => {
        e.stopPropagation();

        const result = await Swal.fire({
            title: '¿Eliminar ítem?',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;

        if (formOrden.tipo_orden === 'Sello') {
            const lista = [...sellosList]; lista.splice(index, 1); setSellosList(lista);
            recalcularTotal(lista, null, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        } else {
            const lista = [...trabajosList]; lista.splice(index, 1); setTrabajosList(lista);
            recalcularTotal(null, lista, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        }
        setActiveModalTab('general');
    };

    const agregarAdicionalDesdeBusqueda = (p) => {
        const nuevo = { id: Date.now(), productoId: p.id, nombreProducto: p.nombre, cantidad: 1, precioUnitario: parseFloat(p.precio), precio: parseFloat(p.precio), detalle: '', esManual: false };
        const lista = [...adicionalesList, nuevo];
        setAdicionalesList(lista);
        setBusquedaAdicional("");
        recalcularTotal(null, null, lista, formOrden.esUrgente, formOrden.cobrarUrgencia);
    };

    const agregarAdicionalManual = () => {
        if (!manualAdicionalDesc || !manualAdicionalPrecio) return;
        const nuevo = { id: Date.now(), productoId: null, nombreProducto: manualAdicionalDesc, cantidad: 1, precioUnitario: parseFloat(manualAdicionalPrecio), precio: parseFloat(manualAdicionalPrecio), detalle: 'Manual', esManual: true };
        const lista = [...adicionalesList, nuevo];
        setAdicionalesList(lista);
        setManualAdicionalDesc(""); setManualAdicionalPrecio("");
        recalcularTotal(null, null, lista, formOrden.esUrgente, formOrden.cobrarUrgencia);
    };

    const actualizarAdicional = (index, campo, valor) => {
        const lista = [...adicionalesList];
        if (campo === 'cantidad') { const cant = parseFloat(valor) || 0; lista[index].cantidad = cant; lista[index].precio = cant * lista[index].precioUnitario; }
        else if (campo === 'precio') { lista[index].precio = parseFloat(valor) || 0; lista[index].precioUnitario = lista[index].precio / (lista[index].cantidad || 1); }
        setAdicionalesList(lista);
        recalcularTotal(null, null, lista, formOrden.esUrgente, formOrden.cobrarUrgencia);
    };

    const quitarAdicional = (index) => {
        const lista = [...adicionalesList]; lista.splice(index, 1); setAdicionalesList(lista);
        recalcularTotal(null, null, lista, formOrden.esUrgente, formOrden.cobrarUrgencia);
    };

    const actualizarItem = (index, campo, valor) => {
        if (formOrden.tipo_orden === 'Sello') {
            const lista = [...sellosList]; lista[index][campo] = valor; setSellosList(lista);
        } else {
            const lista = [...trabajosList]; lista[index][campo] = valor;
            setTrabajosList(lista);
            if (campo === 'precio') recalcularTotal(null, lista, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        }
    };

    const agregarMedida = (itemIndex) => {
        const lista = [...trabajosList];
        lista[itemIndex].medidas.push({ id: Date.now(), ancho: 0, alto: 0, cantidad: 1, esCm: true, detalle: '' });
        setTrabajosList(lista);
        calcularPrecioGrafica(lista[itemIndex]);
        recalcularTotal(null, lista, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
    };

    const quitarMedida = (itemIndex, medidaIndex) => {
        const lista = [...trabajosList];
        if (lista[itemIndex].medidas.length > 1) {
            lista[itemIndex].medidas.splice(medidaIndex, 1);
            setTrabajosList(lista);
            calcularPrecioGrafica(lista[itemIndex]);
            recalcularTotal(null, lista, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        }
    };

    const actualizarMedida = (itemIndex, medidaIndex, campo, valor) => {
        const lista = [...trabajosList];
        lista[itemIndex].medidas[medidaIndex][campo] = valor;
        setTrabajosList(lista);
        if (['ancho', 'alto', 'cantidad', 'esCm'].includes(campo)) {
            calcularPrecioGrafica(lista[itemIndex]);
            recalcularTotal(null, lista, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        }
    };

    const calcularPrecioGrafica = (item) => {
        if (!item.precioBase || !item.unidad) return;
        let precioTotalItem = 0;
        item.medidas.forEach((m) => {
            const cant = parseFloat(m.cantidad) || 1;
            const factor = m.esCm ? 100 : 1;
            const anchoM = (parseFloat(m.ancho) || 0) / factor;
            const altoM = (parseFloat(m.alto) || 0) / factor;

            if (item.unidad === 'm2') precioTotalItem += (anchoM * altoM * item.precioBase * cant);
            else if (item.unidad === 'm Lineal') precioTotalItem += (altoM * item.precioBase * cant);
            else if (item.unidad === 'm2 Ancho Fijo') precioTotalItem += ((item.anchoFijoProd || 0) * altoM * item.precioBase * cant);
            else precioTotalItem += (item.precioBase * cant);
        });
        item.precio = Math.round(precioTotalItem * 100) / 100;
    };

    const seleccionarProductoItem = (index, producto) => {
        if (formOrden.tipo_orden === 'Sello') {
            const lista = [...sellosList];
            lista[index].modeloId = producto.id;
            lista[index].nombreModelo = producto.nombre;
            lista[index].precio = parseFloat(producto.precio);
            setSellosList(lista);
            recalcularTotal(lista, null, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        } else {
            const lista = [...trabajosList];
            lista[index].productoId = producto.id;
            lista[index].nombreProducto = producto.nombre;
            lista[index].precioBase = parseFloat(producto.precio);
            lista[index].unidad = producto.unidad;
            lista[index].anchoFijoProd = parseFloat(producto.ancho_fijo) || 0;
            lista[index].medidas = [{ id: Date.now(), ancho: 0, alto: 0, cantidad: 1, esCm: true, detalle: '' }];
            lista[index].precio = 0;
            if (producto.unidad === 'Unidad') lista[index].precio = parseFloat(producto.precio);
            setTrabajosList(lista);
            recalcularTotal(null, lista, null, formOrden.esUrgente, formOrden.cobrarUrgencia);
        }
        setBusquedaProducto("");
    };

    const recalcularTotal = (sellos, trabajos, adicionales, urgente, cobrarUrgencia) => {
        const esSello = formOrden.tipo_orden === 'Sello';
        const items = esSello ? (sellos || sellosList) : (trabajos || trabajosList);
        const extras = (adicionales || adicionalesList);

        let suma = items.reduce((acc, i) => acc + (parseFloat(i.precio) || 0), 0);
        suma += extras.reduce((acc, i) => acc + (parseFloat(i.precio) || 0), 0);

        const isUrgente = urgente !== undefined ? urgente : formOrden.esUrgente;
        const doCobrar = cobrarUrgencia !== undefined ? cobrarUrgencia : formOrden.cobrarUrgencia;

        if (isUrgente && doCobrar) {
            if (esSello) {
                const costo = parseFloat(config.costo_urgencia_sello || 0);
                suma += (costo * (items.length || 1));
            } else {
                const costo = parseFloat(config.costo_urgencia_trabajo || 0);
                suma += costo;
            }
        }
        setFormOrden(prev => ({ ...prev, montoTotal: suma }));
    };

    const abrirCrear = (tipo) => {
        setModoEdicion(false);
        let fechaAuto = '';
        if (tipo === 'Sello') {
            const diasSemana = { 'Domingo': 0, 'Lunes': 1, 'Martes': 2, 'Miércoles': 3, 'Jueves': 4, 'Viernes': 5, 'Sábado': 6 };
            const diaObjetivo = diasSemana[config.dia_entrega_sellos || 'Viernes'];
            const hoy = new Date();
            let diasFaltantes = diaObjetivo - hoy.getDay();
            if (diasFaltantes <= 0) diasFaltantes += 7;
            const f = new Date(hoy);
            f.setDate(hoy.getDate() + diasFaltantes);
            fechaAuto = f.toISOString().substring(0, 10);
        }

        setFormOrden({
            clienteId: '', clienteNombre: '',
            fechaIngreso: new Date().toISOString().substring(0, 10),
            fechaEntrega: fechaAuto, montoTotal: '', sena: '',
            trabajoTitulo: '', descripcion: '', ubicacionDatos: '',
            esUrgente: false, cobrarUrgencia: true, tipo_orden: tipo === 'Sello' ? 'Sello' : 'Grafica',
            estado: 'Pendiente',
            creadoPor: usuario.nombre
        });
        setSellosList([]); setTrabajosList([]); setAdicionalesList([]);

        if (tipo === 'Sello') {
            setSellosList([{ id: Date.now(), modeloId: '', nombreModelo: '', precio: 0, contenido: '', fuente: '', conRecuadro: false }]);
        } else {
            setTrabajosList([{ id: Date.now(), productoId: '', nombreProducto: '', precio: 0, precioBase: 0, unidad: 'Unidad', detalle: '', ruta: '', anchoFijoProd: 0, medidas: [{ id: Date.now(), ancho: 0, alto: 0, cantidad: 1, esCm: true, detalle: '' }] }]);
        }
        setBusquedaCliente(""); setActiveModalTab('general'); setShowModal(true);
    };

    const ingresarPago = async (orden) => {
        try {
            const saldoPendiente = parseFloat(orden.saldo_pendiente || 0);
            if (saldoPendiente <= 0) {
                return Swal.fire('Ya Pagado', 'Esta orden ya está completamente pagada.', 'info');
            }

            // Obtener cajas disponibles (solo abiertas)
            const resCajas = await axios.get(`${API_URL}/cajas/estado`);
            const cajasDisponibles = resCajas.data.filter(c => c.sesion_id !== null);

            if (cajasDisponibles.length === 0) {
                return Swal.fire('Sin Cajas', 'No hay cajas abiertas para registrar el pago.', 'error');
            }

            // Abrir modal React
            setCajasPagoOrden(cajasDisponibles);
            setCajaSeleccionadaPago(cajasDisponibles[0]?.id || "");
            setMontoPagoOrden(saldoPendiente.toString());
            setMetodoPagoOrden("Efectivo");
            setModalPagoOrden(orden);


        } catch (error) {
            Swal.fire('Error', error.response?.data?.error || 'Error al registrar el pago', 'error');
        }
    };

    const confirmarPagoOrden = async (e) => {
        e.preventDefault();
        const monto = parseFloat(montoPagoOrden);
        const saldoPendiente = parseFloat(modalPagoOrden.saldo_pendiente || 0);

        if (!monto || monto <= 0) {
            return Swal.fire('Error', 'Monto inválido', 'warning');
        }

        if (monto > saldoPendiente) {
            return Swal.fire({
                title: 'Error',
                text: `El monto no puede ser mayor al saldo pendiente ($${saldoPendiente.toFixed(2)})`,
                icon: 'warning'
            });
        }

        if (!cajaSeleccionadaPago) {
            return Swal.fire('Error', 'Seleccione una caja', 'warning');
        }

        try {
            const senaAnterior = parseFloat(modalPagoOrden.sena || 0);
            const senaNueva = senaAnterior + monto;

            await axios.put(`${API_URL}/ordenes/${modalPagoOrden.id}/sena`, {
                sena: senaNueva,
                usuario: usuario.nombre,
                caja_id: cajaSeleccionadaPago,
                metodo_pago: metodoPagoOrden
            });

            Swal.fire('Pago Registrado', `Se registró un pago de $${monto.toFixed(2)}. Nueva seña: $${senaNueva.toFixed(2)}`, 'success');
            setModalPagoOrden(null);
            await cargarDatos();

            // Si está en el modal de edición, actualizar los datos del modal
            if (modoEdicion && idEdicion === modalPagoOrden.id) {
                const ordenActualizada = lista.find(o => o.id === modalPagoOrden.id);
                if (ordenActualizada) {
                    setFormOrden({
                        ...formOrden,
                        sena: senaNueva,
                        saldoPendiente: parseFloat(ordenActualizada.saldo_pendiente || 0)
                    });
                }
            }

        } catch (error) {
            Swal.fire('Error', error.response?.data?.error || 'No se pudo procesar el pago', 'error');
        }
    };

    const abrirEditar = async (orden) => {
        setModoEdicion(true);
        setIdEdicion(orden.id);

        let sellosCargados = [];
        let trabajosCargados = [];
        let adicionalesCargados = [];

        const processExtras = (extrasRaw) => {
            return extrasRaw.map(e => {
                let cantidad = 1;
                let detalleLimpio = e.detalle;
                if (e.detalle && e.detalle.startsWith("Cant:")) {
                    const parts = e.detalle.split('-');
                    const cantPart = parts[0].replace("Cant:", "").trim();
                    cantidad = parseFloat(cantPart) || 1;
                    detalleLimpio = parts.slice(1).join('-').trim();
                }
                return {
                    id: e.id, productoId: e.producto_id, nombreProducto: e.nombre_producto,
                    cantidad: cantidad, precio: parseFloat(e.precio), precioUnitario: parseFloat(e.precio) / cantidad,
                    detalle: detalleLimpio, esManual: !e.producto_id
                };
            });
        };

        if (orden.tipo_orden === 'Sello') {
            try {
                const res = await axios.get(`${API_URL}/ordenes/${orden.id}/sellos`);
                sellosCargados = res.data.map(s => ({
                    id: s.id, modeloId: s.producto_id, nombreModelo: s.nombre_producto,
                    precio: s.precio, contenido: s.contenido, fuente: s.fuente, conRecuadro: s.con_recuadro === 1
                }));
                const resExtras = await axios.get(`${API_URL}/ordenes/${orden.id}/trabajos`);
                adicionalesCargados = processExtras(resExtras.data.filter(t => t.tipo_item === 'extra'));
            } catch (e) { }
            if (sellosCargados.length === 0) sellosCargados.push({ id: 1, nombreModelo: 'Sello Legacy', precio: 0, contenido: orden.contenido_sello || '', conRecuadro: false });
        } else {
            try {
                const res = await axios.get(`${API_URL}/ordenes/${orden.id}/trabajos`);
                const rawTrabajos = res.data.filter(t => t.tipo_item !== 'extra');
                const rawExtras = res.data.filter(t => t.tipo_item === 'extra');

                trabajosCargados = rawTrabajos.map(t => {
                    let medidasRecuperadas = [];
                    if (t.datos_json) { try { medidasRecuperadas = JSON.parse(t.datos_json); } catch (err) { } }
                    if (!medidasRecuperadas || medidasRecuperadas.length === 0) {
                        medidasRecuperadas = [{ id: Date.now(), ancho: 0, alto: 0, cantidad: 1, esCm: true, detalle: '' }];
                    }

                    const productoOriginal = productosGenerales.find(p => p.id === t.producto_id);
                    const unidadRecuperada = productoOriginal ? productoOriginal.unidad : 'Unidad';
                    const anchoFijoRecuperado = productoOriginal ? (parseFloat(productoOriginal.ancho_fijo) || 0) : 0;
                    const precioBaseRecuperado = productoOriginal ? parseFloat(productoOriginal.precio) : 0;

                    return {
                        id: t.id, productoId: t.producto_id, nombreProducto: t.nombre_producto,
                        precio: parseFloat(t.precio), precioBase: precioBaseRecuperado,
                        unidad: unidadRecuperada,
                        detalle: t.detalle, ruta: t.ruta_archivo,
                        medidas: medidasRecuperadas, anchoFijoProd: anchoFijoRecuperado
                    };
                });
                adicionalesCargados = processExtras(rawExtras);
            } catch (e) { }
            if (trabajosCargados.length === 0 && adicionalesCargados.length === 0) {
                trabajosCargados.push({
                    id: 1, productoId: '', nombreProducto: orden.trabajo_titulo,
                    precio: 0, detalle: '', ruta: orden.ubicacion_datos,
                    medidas: [{ id: Date.now(), ancho: 0, alto: 0, cantidad: 1, esCm: true, detalle: '' }], anchoFijoProd: 0
                });
            }
        }

        setFormOrden({
            clienteId: orden.cliente_id, clienteNombre: orden.cliente_nombre,
            fechaIngreso: orden.fecha_ingreso ? orden.fecha_ingreso.substring(0, 10) : '',
            fechaEntrega: orden.fecha_entrega ? orden.fecha_entrega.substring(0, 10) : '',
            montoTotal: orden.monto_total, sena: orden.sena, saldoPendiente: orden.saldo_pendiente || 0,
            trabajoTitulo: orden.trabajo_titulo, descripcion: orden.descripcion,
            ubicacionDatos: orden.ubicacion_datos,
            esUrgente: orden.es_urgente === 1, cobrarUrgencia: true,
            tipo_orden: orden.tipo_orden, estado: orden.estado,
            creadoPor: orden.usuario
        });
        setSellosList(sellosCargados); setTrabajosList(trabajosCargados); setAdicionalesList(adicionalesCargados);
        setBusquedaCliente(orden.cliente_nombre); setActiveModalTab('general'); setShowModal(true);
    };

    const guardar = (e) => {
        e.preventDefault();

        if (!formOrden.clienteId && !modoEdicion) {
            return Swal.fire('Falta Cliente', 'Por favor seleccione un cliente.', 'warning');
        }

        if (!formOrden.fechaEntrega) {
            setActiveModalTab('general');
            return Swal.fire('Falta Fecha', '⚠️ Falta la Fecha de Entrega. Por favor, selecciónela en la pestaña General.', 'warning');
        }

        const cli = clientesBD.find(c => c.id == formOrden.clienteId);

        let titulo = formOrden.trabajoTitulo;
        if (formOrden.tipo_orden === 'Sello') {
            titulo = sellosList.length > 1 ? `Pack ${sellosList.length} Sellos` : (sellosList[0]?.nombreModelo || 'Sello');
        } else {
            titulo = trabajosList.length > 1 ? `Varios Trabajos (${trabajosList.length})` : (trabajosList[0]?.nombreProducto || 'Trabajo Gráfico');
        }

        let costoExtra = 0;
        if (formOrden.esUrgente && formOrden.cobrarUrgencia) {
            costoExtra = formOrden.tipo_orden === 'Sello' ? config.costo_urgencia_sello : config.costo_urgencia_trabajo;
        }

        const senaParsed = parseFloat(formOrden.sena) || 0;
        const montoTotalParsed = parseFloat(formOrden.montoTotal) || 0;

        if (senaParsed > montoTotalParsed) {
            return Swal.fire('Error', `La seña no puede ser mayor al monto total ($${montoTotalParsed})`, 'error');
        }

        const data = {
            ...formOrden,
            clienteId: formOrden.clienteId,
            clienteNombre: cli ? formatNombre(cli) : formOrden.clienteNombre,
            trabajoTitulo: titulo,
            costo_extra_urgencia: costoExtra,
            usuario: usuario.nombre,
            sena: senaParsed,
            sellos: formOrden.tipo_orden === 'Sello' ? sellosList : [],
            trabajos: formOrden.tipo_orden === 'Grafica' ? trabajosList : [],
            adicionales: adicionalesList,
            es_urgente: formOrden.esUrgente
        };

        const endpoint = modoEdicion ? `${API_URL}/ordenes/${idEdicion}` : `${API_URL}/ordenes`;
        const method = modoEdicion ? axios.put : axios.post;

        method(endpoint, data).then(async (res) => {
            const ordenId = modoEdicion ? idEdicion : res.data.id;

            // Cerrar modal y recargar datos primero
            setShowModal(false);
            await cargarDatos();

            // Mostrar confirmación de creación/modificación
            if (res.data.warning) {
                await Swal.fire('Advertencia', res.data.warning, 'warning');
            } else {
                await Swal.fire({
                    icon: 'success',
                    title: modoEdicion ? "Orden Modificada" : "Orden Creada",
                    timer: 1500,
                    showConfirmButton: false
                });
            }

            // Si es una orden NUEVA (no edición) y tiene seña > 0, preguntar si desea registrar en caja
            if (!modoEdicion && senaParsed > 0) {
                const result = await Swal.fire({
                    title: 'Registrar Pago en Caja',
                    html: `<p>Se creó la orden con una seña de <strong>$${senaParsed.toFixed(2)}</strong></p><p>¿Deseas registrar este pago en una caja?</p>`,
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonText: 'Sí, Registrar en Caja',
                    cancelButtonText: 'No, solo guardar seña',
                    confirmButtonColor: '#4caf50',
                    cancelButtonColor: '#6c757d'
                });

                if (result.isConfirmed) {
                    // Obtener cajas disponibles
                    try {
                        const resCajas = await axios.get(`${API_URL}/cajas/estado`);
                        const cajasDisponibles = resCajas.data;

                        if (cajasDisponibles.length === 0) {
                            return Swal.fire('Sin Cajas', 'No hay cajas disponibles. La seña quedó registrada en la orden pero no en caja.', 'warning');
                        }

                        const { value: formValues } = await Swal.fire({
                            title: `Registrar Pago - Orden #${ordenId}`,
                            html: `
                                <div style="text-align:left; margin-bottom:15px;">
                                    <p><strong>Cliente:</strong> ${data.clienteNombre}</p>
                                    <p><strong>Trabajo:</strong> ${titulo}</p>
                                    <p style="color:#4caf50; font-weight:bold; font-size:1.1rem;"><strong>Seña:</strong> $${senaParsed.toFixed(2)}</p>
                                </div>
                                <div style="margin-bottom:10px;">
                                    <label style="display:block; text-align:left; font-weight:bold; margin-bottom:5px;">Caja:</label>
                                    <select id="swal-caja" class="swal2-input" style="width:100%; padding:10px;">
                                        ${cajasDisponibles.map(c => `<option value="${c.id}">${c.nombre} (Saldo: $${c.saldo})</option>`).join('')}
                                    </select>
                                </div>
                                <div style="margin-bottom:10px;">
                                    <label style="display:block; text-align:left; font-weight:bold; margin-bottom:5px;">Método de Pago:</label>
                                    <select id="swal-metodo" class="swal2-input" style="width:100%; padding:10px;">
                                        <option value="Efectivo">Efectivo</option>
                                        <option value="Débito/QR">Débito/QR</option>
                                        <option value="Transferencia">Transferencia</option>
                                        <option value="Crédito">Crédito</option>
                                        <option value="Cheque">Cheque</option>
                                    </select>
                                </div>
                            `,
                            focusConfirm: false,
                            showCancelButton: true,
                            confirmButtonText: 'Registrar en Caja',
                            cancelButtonText: 'Cancelar',
                            preConfirm: () => {
                                const cajaId = document.getElementById('swal-caja').value;
                                const metodo = document.getElementById('swal-metodo').value;
                                return { cajaId, metodo };
                            }
                        });

                        if (formValues) {
                            const { cajaId, metodo } = formValues;

                            await axios.put(`${API_URL}/ordenes/${ordenId}/sena`, {
                                sena: senaParsed,
                                usuario: usuario.nombre,
                                caja_id: cajaId,
                                metodo_pago: metodo
                            });

                            await Swal.fire('Pago Registrado', `Seña de $${senaParsed.toFixed(2)} registrada en caja exitosamente.`, 'success');
                            cargarDatos();
                        }
                    } catch (error) {
                        Swal.fire('Error', error.response?.data?.error || 'Error al registrar en caja', 'error');
                    }
                }
            }
        }).catch(e => {
            Swal.fire('Error', e.response?.data?.error || e.message, 'error');
        });
    };

    const seleccionarCliente = (c) => { setFormOrden({ ...formOrden, clienteId: c.id, clienteNombre: formatNombre(c) }); setBusquedaCliente(formatNombre(c)); setShowClienteResults(false); };

    const cambiarEstado = (id, est) => {
        if (est === 'Terminado') {
            const orden = lista.find(o => o.id === id);
            if (!orden) {
                axios.put(`${API_URL}/ordenes/${id}/estado`, { estado: est, usuario_estado: usuario.nombre }).then(cargarDatos);
                return;
            }

            const cliente = clientesBD.find(c => c.id === orden.cliente_id);
            const tieneWhatsApp = cliente && cliente.celular;

            if (tieneWhatsApp) {
                Swal.fire({
                    title: '¡Trabajo Terminado!',
                    html: `<p>El trabajo <strong>${orden.trabajo_titulo}</strong> ha sido marcado como terminado.</p><p>¿Deseas notificar al cliente <strong>${orden.cliente_nombre}</strong> por WhatsApp?</p>`,
                    icon: 'success',
                    showCancelButton: true,
                    confirmButtonText: '<i class="fab fa-whatsapp"></i> Enviar WhatsApp',
                    cancelButtonText: 'Solo Guardar',
                    confirmButtonColor: '#25d366',
                    cancelButtonColor: '#6c757d'
                }).then((result) => {
                    axios.put(`${API_URL}/ordenes/${id}/estado`, { estado: est, usuario_estado: usuario.nombre }).then(cargarDatos);

                    if (result.isConfirmed) {
                        const mensaje = WhatsAppUtils.mensajes.ordenTerminada(
                            orden.cliente_nombre,
                            orden.trabajo_titulo,
                            orden.fecha_entrega,
                            config
                        );
                        WhatsAppUtils.abrirChat(cliente.celular, mensaje);
                    }
                });
            } else {
                axios.put(`${API_URL}/ordenes/${id}/estado`, { estado: est, usuario_estado: usuario.nombre }).then(cargarDatos);
            }
        } else {
            axios.put(`${API_URL}/ordenes/${id}/estado`, { estado: est, usuario_estado: usuario.nombre }).then(cargarDatos);
        }
    };

    const confirmarAnulacion = () => { if (!modalAnular) return; axios.put(`${API_URL}/ordenes/${modalAnular}/estado`, { estado: 'Anulado', usuario_estado: usuario.nombre }).then(() => { setModalAnular(null); if (modoEdicion) setShowModal(false); cargarDatos(); }); };

    const listaFiltrada = lista.filter(o => {
        const esSello = o.tipo_orden === 'Sello';
        if (activeTab === 'Grafica' && esSello) return false; if (activeTab === 'Sello' && !esSello) return false;

        if (filtroSoloUrgentes && o.es_urgente !== 1) return false;

        if (filtroEstado !== 'Todos' && o.estado !== filtroEstado) return false;
        const texto = busqueda.toLowerCase();
        const matchTexto = (o.cliente_nombre || '').toLowerCase().includes(texto) || (o.trabajo_titulo || '').toLowerCase().includes(texto) || o.id.toString().includes(texto);
        let matchFecha = true;
        const campoFecha = filtroTipoFecha === 'ingreso' ? o.fecha_ingreso : o.fecha_entrega;
        if (campoFecha) { const fechaItem = campoFecha.substring(0, 10); if (fechaDesde && fechaItem < fechaDesde) matchFecha = false; if (fechaHasta && fechaItem > fechaHasta) matchFecha = false; } else if (filtroTipoFecha === 'entrega' && (fechaDesde || fechaHasta)) { matchFecha = false; }
        return matchTexto && matchFecha;
    });

    const seleccionarRutaParaItem = async (index) => { if (window.electronAPI && window.electronAPI.seleccionarArchivo) { try { const ruta = await window.electronAPI.seleccionarArchivo(); if (ruta) actualizarItem(index, 'ruta', ruta); } catch (error) { console.error("Error Electron:", error); } } else { alert("Esta función requiere la aplicación de escritorio."); } };
    const listaItemsActiva = formOrden.tipo_orden === 'Sello' ? sellosList : trabajosList;

    return (
        <div>
            <div className="module-header">
                <h1>Órdenes</h1>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button className="btn-primary" onClick={() => abrirCrear('Grafica')}><FaPenNib /> Nueva Gráfica</button>
                    <button className="btn-primary" style={{ background: '#5e35b1' }} onClick={() => abrirCrear('Sello')}><FaStamp /> Nuevo Sello</button>
                </div>
            </div>
            <div className="tabs-container">
                <button className={`tab-button ${activeTab === 'Grafica' ? 'active' : ''}`} onClick={() => setActiveTab('Grafica')}><FaPenNib /> Gráfica</button>
                <button className={`tab-button ${activeTab === 'Sello' ? 'active' : ''}`} onClick={() => setActiveTab('Sello')}><FaStamp /> Sellos</button>
            </div>
            <div style={{ background: 'white', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #ddd' }}>
                <div style={{ display: 'flex', gap: '15px', marginBottom: '15px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div style={{ flex: 2 }}><label className="form-label">Buscar</label><input className="form-input" placeholder="..." value={busqueda} onChange={e => setBusqueda(e.target.value)} /></div>
                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><div style={{ display: 'flex', background: '#eee', borderRadius: '5px', padding: '2px' }}><button onClick={() => setFiltroTipoFecha('ingreso')} style={{ border: 'none', background: filtroTipoFecha === 'ingreso' ? 'white' : 'transparent', padding: '5px 10px', borderRadius: '4px', cursor: 'pointer', fontWeight: filtroTipoFecha === 'ingreso' ? 'bold' : 'normal' }}>Relevamiento</button><button onClick={() => setFiltroTipoFecha('entrega')} style={{ border: 'none', background: filtroTipoFecha === 'entrega' ? 'white' : 'transparent', padding: '5px 10px', borderRadius: '4px', cursor: 'pointer', fontWeight: filtroTipoFecha === 'entrega' ? 'bold' : 'normal' }}>Entrega</button></div></div>
                    <div style={{ flex: 1 }}><label className="form-label">Desde</label><input type="date" className="form-input" value={fechaDesde} onChange={e => setFechaDesde(e.target.value)} /></div>
                    <div style={{ flex: 1 }}><label className="form-label">Hasta</label><input type="date" className="form-input" value={fechaHasta} onChange={e => setFechaHasta(e.target.value)} /></div>
                </div>

                {/* NUEVA FILA: FILTRO URGENTE + ESTADOS */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', flexWrap: 'wrap', gap: '10px' }}>
                    {/* Switch Urgentes */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', background: '#f9f9f9', padding: '5px 10px', borderRadius: '20px', border: '1px solid #eee' }} onClick={() => setFiltroSoloUrgentes(!filtroSoloUrgentes)}>
                        <span style={{ fontWeight: 'bold', color: filtroSoloUrgentes ? '#d32f2f' : '#666', fontSize: '0.9rem' }}>Sólo Urgentes</span>
                        <div className={`toggle-switch ${filtroSoloUrgentes ? 'urgent' : ''}`} style={{ transform: 'scale(0.8)', margin: 0 }}>
                            <div className="toggle-circle"></div>
                        </div>
                    </div>

                    {/* Filtros Estado */}
                    <div className="status-filter-container" style={{ margin: 0 }}>
                        {['Todos', 'Pendiente', 'En Proceso', 'Terminado', 'Entregado', 'Anulado'].map(est => (
                            <button key={est} className={`status-filter-btn ${filtroEstado === est ? 'active' : ''}`} onClick={() => setFiltroEstado(est)}>{est}</button>
                        ))}
                    </div>
                </div>
            </div>

            <div className="table-container">
                <table>
                    <thead><tr><th>#</th><th>Cliente</th><th>{activeTab === 'Sello' ? 'Detalle Sello' : 'Trabajo'}</th><th>Relev.</th><th>Entrega</th><th>Estado</th><th>Saldo</th><th>Creado Por</th><th>Modif. Por</th><th>Acciones</th></tr></thead>
                    <tbody>{listaFiltrada.map(o => {
                        const cliente = clientesBD.find(c => c.id === o.cliente_id);
                        const tieneTelefono = cliente && cliente.celular;
                        const montoTotal = parseFloat(o.monto_total || 0);
                        const senaActual = parseFloat(o.sena || 0);
                        const saldoPendiente = parseFloat(o.saldo_pendiente || 0);
                        const estaPagado = saldoPendiente <= 0;
                        const estaSeñado = !estaPagado && senaActual > 0;

                        return (<tr key={o.id} onClick={() => abrirEditar(o)} style={{ cursor: 'pointer', borderLeft: o.es_urgente ? '5px solid #d32f2f' : 'none', opacity: o.estado === 'Anulado' ? 0.6 : 1, background: o.estado === 'Anulado' ? '#fafafa' : 'white' }}>
                            <td style={{ fontWeight: 'bold' }}>#{o.id}</td>
                            <td>{o.cliente_nombre}</td>
                            <td>{o.trabajo_titulo} {o.es_urgente && <span style={{ background: '#ffebee', color: '#d32f2f', padding: '2px 5px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold' }}>URGENTE</span>}</td>
                            <td>{formatDate(o.fecha_ingreso)}</td>
                            <td>{formatDate(o.fecha_entrega)}</td>
                            <td onClick={e => e.stopPropagation()}>
                                <select className="status-select" value={o.estado} onChange={e => cambiarEstado(o.id, e.target.value)} style={{ backgroundColor: getBgColor(o.estado) }}>
                                    <option>Pendiente</option><option>En Proceso</option><option>Terminado</option><option>Entregado</option><option disabled>Anulado</option>
                                </select>
                            </td>
                            <td onClick={e => e.stopPropagation()}>
                                {estaPagado ? (
                                    <span style={{ background: '#4caf50', color: 'white', padding: '3px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', display: 'inline-block' }}>PAGADO</span>
                                ) : estaSeñado ? (
                                    <span style={{ background: '#ff9800', color: 'white', padding: '3px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', display: 'inline-block' }}>SEÑADO</span>
                                ) : (
                                    <span style={{ color: '#d32f2f', fontWeight: 'bold' }}>${saldoPendiente.toFixed(2)}</span>
                                )}
                            </td>
                            <td style={{ fontSize: '0.8rem', color: '#666' }}>{o.usuario}</td>
                            <td style={{ fontSize: '0.8rem', color: '#555' }}>{o.usuario_estado || '-'}</td>
                            <td style={{ textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                                <button className="action-btn" title="Modificar" onClick={() => abrirEditar(o)} style={{ color: '#1976d2' }}>
                                    <FaEdit />
                                </button>
                                {!estaPagado && o.estado !== 'Anulado' && (
                                    <button
                                        className="action-btn"
                                        title="Ingresar Pago"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            ingresarPago(o);
                                        }}
                                        style={{ color: '#4caf50' }}
                                    >
                                        <FaDollarSign />
                                    </button>
                                )}
                                {tieneTelefono && (
                                    <button
                                        className="action-btn"
                                        title="WhatsApp"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            WhatsAppUtils.abrirChat(
                                                cliente.celular,
                                                WhatsAppUtils.mensajes.consultaOrden(o.cliente_nombre, o.trabajo_titulo, config)
                                            );
                                        }}
                                        style={{ color: '#25d366' }}
                                    >
                                        <FaWhatsapp />
                                    </button>
                                )}
                                {o.estado !== 'Anulado' && (
                                    <button className="action-btn" title="Anular" onClick={() => setModalAnular(o.id)} style={{ color: '#d32f2f' }}>
                                        <FaBan />
                                    </button>
                                )}
                            </td>
                        </tr>);
                    })}</tbody>
                </table>
            </div>
            {showModal && <div className="modal-overlay"><div className="modal-content" style={{ maxWidth: '800px' }}>

                {/* --- CABECERA DE ORDEN (SOLO EN MODO EDICIÓN) --- */}
                <div style={{ borderBottom: '1px solid #eee', paddingBottom: '15px', marginBottom: '15px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                            <h2 style={{ margin: 0, marginBottom: '5px', color: '#333' }}>
                                {formOrden.clienteNombre
                                    ? `Orden de ${formOrden.tipo_orden === 'Sello' ? 'Sellos' : 'Trabajo'} - ${formOrden.clienteNombre}`
                                    : `${modoEdicion ? 'Modificar' : 'Nueva'} Orden (${formOrden.tipo_orden})`
                                }
                                {modoEdicion && <span style={{ fontSize: '1rem', marginLeft: '10px', color: '#666' }}>#{idEdicion}</span>}
                            </h2>
                            {modoEdicion && formOrden.creadoPor && (<small style={{ color: '#666' }}>Creado por: <strong>{formOrden.creadoPor}</strong></small>)}
                        </div>
                        <button type="button" onClick={() => setShowModal(false)} className="modal-close-header">&times;</button>
                    </div>

                    {modoEdicion && (
                        <div style={{ display: 'flex', gap: '20px', marginTop: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', background: '#f5f5f5', padding: '5px 10px', borderRadius: '5px' }}>
                                <span style={{ fontWeight: 'bold', color: '#555', fontSize: '0.9rem' }}>Relevamiento:</span>
                                <span style={{ fontSize: '0.9rem' }}>{formOrden.fechaIngreso ? formatDate(formOrden.fechaIngreso) : formatDate(new Date().toISOString())}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', background: '#e3f2fd', padding: '5px 10px', borderRadius: '5px' }}>
                                <span style={{ fontWeight: 'bold', color: '#0d47a1', fontSize: '0.9rem' }}>Entrega:</span>
                                <input type="date" className="form-input" style={{ padding: '2px 5px', width: 'auto', border: 'none', background: 'transparent', fontWeight: 'bold', color: '#0d47a1' }} required value={formOrden.fechaEntrega} disabled={!formOrden.esUrgente && formOrden.tipo_orden === 'Sello'} onChange={e => setFormOrden({ ...formOrden, fechaEntrega: e.target.value })} />
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', background: getBgColor(formOrden.estado), padding: '5px 10px', borderRadius: '5px', transition: 'background 0.3s' }}>
                                <span style={{ fontWeight: 'bold', color: 'white', fontSize: '0.9rem' }}>Estado:</span>
                                <select value={formOrden.estado} onChange={handleEstadoChangeModal} className="form-input" style={{ padding: '2px 5px', width: 'auto', border: 'none', background: 'transparent', fontWeight: 'bold', color: 'white', cursor: 'pointer', outline: 'none' }}>
                                    <option style={{ color: '#333' }} value="Pendiente">Pendiente</option>
                                    <option style={{ color: '#333' }} value="En Proceso">En Proceso</option>
                                    <option style={{ color: '#333' }} value="Terminado">Terminado</option>
                                    <option style={{ color: '#333' }} value="Entregado">Entregado</option>
                                    <option style={{ color: '#333' }} value="Anulado">Anulado</option>
                                </select>
                            </div>
                        </div>
                    )}
                </div>

                <form onSubmit={guardar}>
                    <div className="modal-tabs">
                        <div className={`modal-tab ${activeModalTab === 'general' ? 'active' : ''}`} onClick={() => setActiveModalTab('general')}><FaClipboardList /> General</div>
                        {listaItemsActiva.map((item, idx) => (
                            <div key={item.id} className={`modal-tab ${activeModalTab === idx ? 'active' : ''}`} onClick={() => setActiveModalTab(idx)}>
                                {formOrden.tipo_orden === 'Sello' ? <FaStamp /> : <FaPenNib />} {idx + 1}
                                <button type="button" className="tab-close-btn" onClick={(e) => quitarItem(idx, e)}>&times;</button>
                            </div>
                        ))}
                        <div className="modal-tab modal-tab-add" onClick={agregarItem} title="Agregar item">+</div>
                    </div>
                    {activeModalTab === 'general' && (
                        <div>
                            <div className="form-group" style={{ position: 'relative' }}>
                                <label className="form-label">Cliente</label>
                                <input className="form-input" placeholder="Buscar..." value={busquedaCliente} disabled={modoEdicion} style={modoEdicion ? { background: '#f5f5f5', color: '#555' } : {}} onChange={e => { setBusquedaCliente(e.target.value); setShowClienteResults(true); }} onFocus={() => !modoEdicion && setShowClienteResults(true)} />
                                {showClienteResults && busquedaCliente.length > 0 && !modoEdicion && (<div className="search-dropdown">{clientesBD.filter(c => formatNombre(c).toLowerCase().includes(busquedaCliente.toLowerCase())).map(c => (<div key={c.id} className="search-item" onClick={() => seleccionarCliente(c)}><strong>{formatNombre(c)}</strong></div>))}</div>)}
                            </div>
                            <div style={{ marginBottom: '15px' }}>
                                <label className="form-label">Resumen Ítems Principales:</label>
                                {listaItemsActiva.map((item, i) => (
                                    <div key={item.id} className="item-summary">
                                        <span><strong>#{i + 1}:</strong> {formOrden.tipo_orden === 'Sello' ? (item.nombreModelo || '(Sin modelo)') : (item.nombreProducto || 'Trabajo a medida')}</span>
                                        <span>${item.precio}</span>
                                    </div>
                                ))}
                                {listaItemsActiva.length === 0 && <div style={{ color: '#999', fontStyle: 'italic' }}>Sin ítems agregados</div>}
                            </div>
                            <div className="form-group"><label className="form-label">Descripción General / Notas</label><textarea className="form-textarea" value={formOrden.descripcion} onChange={e => setFormOrden({ ...formOrden, descripcion: e.target.value })}></textarea></div>
                            <div style={{ marginBottom: '20px', padding: '15px', background: '#f1f8e9', borderRadius: '8px', border: '1px solid #c5e1a5' }}>
                                <h4 style={{ marginTop: 0, color: '#33691e', marginBottom: '10px' }}>Adicionales / Insumos / Recargos</h4>
                                <div style={{ display: 'flex', gap: '10px', marginBottom: '10px', position: 'relative' }}>
                                    <div style={{ flex: 2, position: 'relative' }}>
                                        <input className="form-input" placeholder="🔍 Buscar producto adicional..." value={busquedaAdicional} onChange={e => setBusquedaAdicional(e.target.value)} />
                                        {busquedaAdicional.length > 1 && (
                                            <div className="search-dropdown" style={{ maxHeight: '150px' }}>
                                                {productosGenerales.filter(p => p.nombre.toLowerCase().includes(busquedaAdicional.toLowerCase())).map(p => (
                                                    <div key={p.id} className="search-item" onClick={() => agregarAdicionalDesdeBusqueda(p)}><strong>{p.nombre}</strong> (${p.precio})</div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ flex: 3, display: 'flex', gap: '5px' }}>
                                        <input className="form-input" placeholder="Manual Detalle" value={manualAdicionalDesc} onChange={e => setManualAdicionalDesc(e.target.value)} />
                                        <input type="number" className="form-input" style={{ width: '80px' }} placeholder="$" value={manualAdicionalPrecio} onChange={e => setManualAdicionalPrecio(e.target.value)} />
                                        <button className="btn-primary" type="button" onClick={agregarAdicionalManual} style={{ padding: '0 15px' }}><FaPlus /></button>
                                    </div>
                                </div>
                                {adicionalesList.length > 0 ? (
                                    <table style={{ width: '100%', fontSize: '0.9rem', background: 'white' }}>
                                        <thead><tr style={{ background: '#e8f5e9' }}><th style={{ textAlign: 'left', padding: '5px' }}>Item</th><th style={{ width: '60px' }}>Cant.</th><th style={{ width: '80px' }}>Total</th><th style={{ width: '30px' }}></th></tr></thead>
                                        <tbody>{adicionalesList.map((ad, idx) => (<tr key={ad.id} style={{ borderBottom: '1px solid #eee' }}><td style={{ padding: '5px' }}>{ad.nombreProducto}</td><td style={{ padding: '5px' }}><input type="number" value={ad.cantidad} onChange={e => actualizarAdicional(idx, 'cantidad', e.target.value)} style={{ width: '50px', padding: '2px' }} /></td><td style={{ padding: '5px' }}><input type="number" value={ad.precio} onChange={e => actualizarAdicional(idx, 'precio', e.target.value)} style={{ width: '70px', padding: '2px' }} /></td><td style={{ padding: '5px', textAlign: 'center' }}><FaTrash style={{ color: 'red', cursor: 'pointer' }} onClick={() => quitarAdicional(idx)} /></td></tr>))}</tbody>
                                    </table>
                                ) : <div style={{ color: '#888', fontSize: '0.8rem', fontStyle: 'italic' }}>No hay adicionales.</div>}
                            </div>

                            <div style={{ background: '#fff3e0', padding: '15px', borderRadius: '8px', border: '1px solid #ffe0b2', marginBottom: '15px' }}>
                                <div className="col">
                                    <label className="form-label" style={{ color: '#d32f2f', display: 'flex', justifyContent: 'space-between' }}>
                                        <span>¿URGENTE?</span>
                                        {formOrden.esUrgente && <span style={{ fontSize: '0.8rem', color: '#666' }}>(Fecha Manual)</span>}
                                        {!formOrden.esUrgente && formOrden.tipo_orden === 'Sello' && <span style={{ fontSize: '0.8rem', color: '#666' }}>(Fecha Auto: {config.dia_entrega_sellos || 'Viernes'})</span>}
                                    </label>
                                    <div className={`toggle-container`} onClick={handleUrgenciaChange}><div className={`toggle-switch ${formOrden.esUrgente ? 'urgent' : ''}`}><div className="toggle-circle"></div></div></div>
                                </div>
                                {formOrden.esUrgente && (
                                    <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center' }}>
                                        <input type="checkbox" checked={formOrden.cobrarUrgencia} onChange={e => { setFormOrden({ ...formOrden, cobrarUrgencia: e.target.checked }); recalcularTotal(null, null, null, formOrden.esUrgente, e.target.checked); }} style={{ marginRight: '10px', transform: 'scale(1.2)' }} />
                                        <label style={{ fontWeight: 'bold' }}>¿Cobrar costo extra de urgencia?</label>
                                    </div>
                                )}
                            </div>
                            <div className="row" style={{ marginTop: '15px', background: '#eee', padding: '15px', borderRadius: '8px' }}>
                                <div className="col"><label className="form-label">Total ($)</label><input type="number" className="form-input" value={formOrden.montoTotal} onChange={e => setFormOrden({ ...formOrden, montoTotal: e.target.value })} /></div>
                                <div className="col">
                                    <label className="form-label">Seña ($) {modoEdicion && <span style={{ fontSize: '0.8rem', color: '#666' }}></span>}</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={formOrden.sena}
                                        disabled={modoEdicion}
                                        style={modoEdicion ? { background: '#f5f5f5', color: '#888', cursor: 'not-allowed' } : {}}
                                        onChange={e => {
                                            const senaNueva = parseFloat(e.target.value || 0);
                                            const montoMax = parseFloat(formOrden.montoTotal || 0);
                                            if (senaNueva > montoMax) {
                                                Swal.fire('Error', `La seña no puede ser mayor al monto total ($${montoMax})`, 'error');
                                                setFormOrden({ ...formOrden, sena: montoMax });
                                            } else {
                                                setFormOrden({ ...formOrden, sena: e.target.value });
                                            }
                                        }}
                                    />
                                </div>
                                <div className="col"><label className="form-label">Saldo ($)</label><input type="number" className="form-input" readOnly value={(parseFloat(formOrden.montoTotal || 0) - parseFloat(formOrden.sena || 0)).toFixed(2)} style={{ background: '#e0e0e0', fontWeight: 'bold', color: '#d32f2f' }} /></div>
                            </div>

                            {!modoEdicion && (
                                <div className="form-group" style={{ marginTop: '15px' }}>
                                    <label className="form-label">Fecha Entrega *
                                        {!formOrden.esUrgente && formOrden.tipo_orden === 'Sello' && (<span style={{ fontWeight: 'normal', color: '#666', marginLeft: '5px', fontSize: '0.85rem' }}>(Automática: {config.dia_entrega_sellos || 'Viernes'})</span>)}
                                    </label>
                                    <input type="date" className="form-input" required value={formOrden.fechaEntrega} disabled={!formOrden.esUrgente && formOrden.tipo_orden === 'Sello'} onChange={e => setFormOrden({ ...formOrden, fechaEntrega: e.target.value })} />
                                </div>
                            )}

                        </div>
                    )}
                    {typeof activeModalTab === 'number' && (
                        <div style={{ background: '#e3f2fd', padding: '15px', borderRadius: '8px', marginBottom: '15px' }}>
                            <h4 style={{ marginTop: 0, color: '#0d47a1' }}>{formOrden.tipo_orden === 'Sello' ? 'Sello' : 'Trabajo'} #{activeModalTab + 1}</h4>
                            <div className="form-group" style={{ position: 'relative' }}>
                                <label className="form-label">Producto / Servicio</label>
                                <input className="form-input" placeholder="Buscar..." value={(formOrden.tipo_orden === 'Sello' ? sellosList[activeModalTab].nombreModelo : trabajosList[activeModalTab].nombreProducto) || busquedaProducto} onChange={e => { setBusquedaProducto(e.target.value); if (e.target.value === '') actualizarItem(activeModalTab, formOrden.tipo_orden === 'Sello' ? 'modeloId' : 'productoId', ''); }} onFocus={() => setBusquedaProducto('')} />
                                {busquedaProducto.length > 0 && !(formOrden.tipo_orden === 'Sello' ? sellosList[activeModalTab].modeloId : trabajosList[activeModalTab].productoId) && (<div className="search-dropdown">{(formOrden.tipo_orden === 'Sello' ? productosSellos : productosGenerales).filter(p => p.nombre.toLowerCase().includes(busquedaProducto.toLowerCase())).map(p => (<div key={p.id} className="search-item" onClick={() => seleccionarProductoItem(activeModalTab, p)}><strong>{p.nombre}</strong> - ${p.precio}</div>))}</div>)}
                            </div>
                            {formOrden.tipo_orden === 'Sello' ? (
                                <>
                                    <div className="form-group"><label className="form-label">Contenido (Texto)</label><textarea className="form-textarea" required value={sellosList[activeModalTab].contenido} onChange={e => actualizarItem(activeModalTab, 'contenido', e.target.value)}></textarea></div>
                                    <div className="row"><div className="col"><label className="form-label">Fuente</label><input className="form-input" value={sellosList[activeModalTab].fuente} onChange={e => actualizarItem(activeModalTab, 'fuente', e.target.value)} /></div><div className="col" style={{ display: 'flex', alignItems: 'center' }}><label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}><input type="checkbox" style={{ width: '20px', height: '20px', marginRight: '10px' }} checked={sellosList[activeModalTab].conRecuadro} onChange={e => actualizarItem(activeModalTab, 'conRecuadro', e.target.checked)} /> Con Recuadro</label></div></div>
                                </>
                            ) : (
                                <>
                                    {(trabajosList[activeModalTab].unidad !== 'Unidad') && (
                                        <div style={{ background: '#fff3e0', padding: '10px', borderRadius: '5px', marginBottom: '15px', border: '1px solid #ffe0b2' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px', alignItems: 'center' }}>
                                                <label className="form-label" style={{ color: '#e65100', margin: 0 }}>Calculadora ({trabajosList[activeModalTab].unidad}) {trabajosList[activeModalTab].unidad === 'm2 Ancho Fijo' && (<span style={{ fontSize: '0.8rem', color: '#333', marginLeft: '10px', background: '#eee', padding: '2px 5px', borderRadius: '4px' }}>Ancho Rollo: {trabajosList[activeModalTab].anchoFijoProd}m</span>)}</label>
                                                <button type="button" onClick={() => agregarMedida(activeModalTab)} className="btn-primary" style={{ padding: '2px 8px', fontSize: '0.8rem' }}>+ Medida</button>
                                            </div>
                                            {trabajosList[activeModalTab].medidas.map((medida, mIdx) => (
                                                <div key={medida.id} style={{ display: 'flex', flexDirection: 'column', marginBottom: '10px', borderBottom: '1px dashed #ccc', paddingBottom: '10px' }}>
                                                    <div style={{ display: 'flex', gap: '5px', alignItems: 'end', marginBottom: '5px' }}>
                                                        {trabajosList[activeModalTab].unidad === 'm2' && (<div style={{ flex: 1 }}><small>Ancho</small><input type="number" className="form-input" style={{ padding: '5px' }} value={medida.ancho} onChange={e => actualizarMedida(activeModalTab, mIdx, 'ancho', e.target.value)} /></div>)}
                                                        <div style={{ flex: 1 }}><small>{trabajosList[activeModalTab].unidad === 'm2' ? 'Alto' : 'Largo'}</small><input type="number" className="form-input" style={{ padding: '5px' }} value={medida.alto} onChange={e => actualizarMedida(activeModalTab, mIdx, 'alto', e.target.value)} /></div>
                                                        <div style={{ flex: 0.5 }}><small>Cant.</small><input type="number" className="form-input" style={{ padding: '5px' }} value={medida.cantidad} onChange={e => actualizarMedida(activeModalTab, mIdx, 'cantidad', e.target.value)} /></div>
                                                        <div style={{ flex: 0.8, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><small style={{ visibility: 'hidden' }}>Unidad</small><div className="toggle-container" onClick={() => actualizarMedida(activeModalTab, mIdx, 'esCm', !medida.esCm)} style={{ fontSize: '0.7rem' }}><span style={{ fontWeight: !medida.esCm ? 'bold' : 'normal' }}>M</span><div className={`toggle-switch ${medida.esCm ? 'active' : ''}`} style={{ width: '30px', height: '16px' }}><div className="toggle-circle" style={{ width: '12px', height: '12px', top: '2px', left: '2px' }}></div></div><span style={{ fontWeight: medida.esCm ? 'bold' : 'normal' }}>CM</span></div></div>
                                                        <button type="button" onClick={() => quitarMedida(activeModalTab, mIdx)} style={{ color: 'red', border: 'none', background: 'none', cursor: 'pointer', marginBottom: '5px' }}><FaTrash size={14} /></button>
                                                    </div>
                                                    <div><input className="form-input" placeholder="Detalle impresión (ej: pony)" style={{ padding: '5px', fontSize: '0.9rem', background: 'white' }} value={medida.detalle || ''} onChange={e => actualizarMedida(activeModalTab, mIdx, 'detalle', e.target.value)} /></div>
                                                </div>
                                            ))}
                                            <div style={{ textAlign: 'right', marginTop: '5px', fontSize: '0.9rem', color: '#e65100' }}>Precio Base: ${trabajosList[activeModalTab].precioBase} / {trabajosList[activeModalTab].unidad}</div>
                                        </div>
                                    )}
                                    <div className="row"><div className="col"><label className="form-label">Precio Item ($)</label><input type="number" className="form-input" value={trabajosList[activeModalTab].precio} onChange={e => actualizarItem(activeModalTab, 'precio', e.target.value)} /></div></div>
                                    <div className="form-group" style={{ marginTop: '10px' }}><label className="form-label">Detalle del Trabajo</label><textarea className="form-textarea" required value={trabajosList[activeModalTab].detalle} onChange={e => actualizarItem(activeModalTab, 'detalle', e.target.value)}></textarea></div>
                                    <div className="form-group"><label className="form-label">Ruta Archivos</label><div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}><textarea className="form-input" style={{ minHeight: '45px', resize: 'vertical', fontFamily: 'monospace', fontSize: '0.9rem', color: '#0d47a1' }} value={trabajosList[activeModalTab].ruta || ''} onChange={e => actualizarItem(activeModalTab, 'ruta', e.target.value)} placeholder="C:\Clientes\Ejemplo..."></textarea><button type="button" className="btn-light" style={{ height: '45px', padding: '0 15px', border: '1px solid #ccc', background: '#e3f2fd', cursor: 'pointer' }} title="Buscar Ruta" onClick={() => seleccionarRutaParaItem(activeModalTab)}><FaFolderOpen size={20} color="#0d47a1" /></button></div></div>
                                </>
                            )}
                        </div>
                    )}
                    <div className="modal-actions" style={{ justifyContent: modoEdicion ? 'space-between' : 'flex-end', marginTop: '20px' }}>
                        {modoEdicion && (<button type="button" className="btn-cancel" style={{ background: '#d32f2f', color: 'white', marginRight: 'auto' }} onClick={() => { setModalAnular(idEdicion); }}><FaBan /> Anular Orden</button>)}
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                            {modoEdicion && parseFloat(formOrden.saldoPendiente || 0) > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const ordenData = lista.find(o => o.id === idEdicion);
                                        if (ordenData) ingresarPago(ordenData);
                                    }}
                                    className="btn-primary"
                                    style={{ background: '#4caf50', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                                >
                                    <FaDollarSign /> Ingresar Pago
                                </button>
                            )}
                            <button type="button" className="btn-cancel" onClick={() => setShowModal(false)}>Cancelar</button>
                            <button type="submit" className="btn-primary">{modoEdicion ? 'Modificar' : 'Crear'}</button>
                        </div>
                    </div>
                </form>
            </div></div>}
            {modalAnular && (<div className="modal-overlay"><div className="modal-content confirm-modal"><div className="confirm-icon"><FaExclamationTriangle /></div><h3>¿Estás seguro?</h3><p style={{ color: '#666', marginBottom: '20px' }}>Vas a anular la orden <strong>#{modalAnular}</strong>.<br />Esta acción cambiará el estado a "Anulado" pero mantendrá el registro.</p><div className="confirm-actions"><button className="btn-cancel" onClick={() => setModalAnular(null)}>Cancelar</button><button className="btn-primary" style={{ background: '#d32f2f' }} onClick={confirmarAnulacion}>Sí, Anular</button></div></div></div>)}
            {modalPagoOrden && (<div className="modal-overlay" style={{ zIndex: 3000 }}><div className="modal-content" style={{ maxWidth: '400px' }}><div style={{ background: '#2e7d32', color: 'white', padding: '15px', borderRadius: '5px 5px 0 0', margin: '-20px -20px 20px -20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0 }}>Registrar Pago</h3><button onClick={() => setModalPagoOrden(null)} style={{ background: 'none', border: 'none', color: 'white', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button></div><div style={{ background: '#f5f5f5', padding: '15px', borderRadius: '5px', marginBottom: '15px' }}><div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '5px' }}>Orden #{modalPagoOrden.id}</div><div style={{ fontWeight: 'bold', marginBottom: '3px' }}>{modalPagoOrden.cliente_nombre}</div><div style={{ fontSize: '0.9rem', color: '#666', marginBottom: '10px' }}>{modalPagoOrden.trabajo_titulo}</div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '3px' }}><span>Monto Total:</span><span style={{ fontWeight: 'bold' }}>${parseFloat(modalPagoOrden.monto_total || 0).toFixed(2)}</span></div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '3px' }}><span>Seña Actual:</span><span style={{ fontWeight: 'bold' }}>${parseFloat(modalPagoOrden.sena || 0).toFixed(2)}</span></div><div style={{ borderTop: '1px solid #ddd', marginTop: '8px', paddingTop: '8px', display: 'flex', justifyContent: 'space-between' }}><span style={{ fontWeight: 'bold' }}>Saldo Pendiente:</span><span style={{ color: '#d32f2f', fontSize: '1.3rem', fontWeight: 'bold' }}>${parseFloat(modalPagoOrden.saldo_pendiente || 0).toFixed(2)}</span></div></div><form onSubmit={confirmarPagoOrden}><label className="form-label">Monto a Pagar ($)</label><input type="number" className="form-input" value={montoPagoOrden} onChange={e => setMontoPagoOrden(e.target.value)} autoFocus required min="0.01" step="0.01" /><label className="form-label">Caja Destino</label><select className="form-input" value={cajaSeleccionadaPago} onChange={e => setCajaSeleccionadaPago(e.target.value)}>{cajasPagoOrden.map(c => <option key={c.id} value={c.id}>{c.nombre} (Saldo: ${c.saldo})</option>)}</select>{cajasPagoOrden.length === 0 && <small style={{ color: 'red', display: 'block', marginTop: '5px' }}>⚠️ Debes tener una caja abierta.</small>}<label className="form-label" style={{ marginTop: '10px' }}>Método de Pago</label><select className="form-input" value={metodoPagoOrden} onChange={e => setMetodoPagoOrden(e.target.value)}><option>Efectivo</option><option>Débito/QR</option><option>Transferencia</option><option>Crédito</option><option>Cheque</option></select><div className="modal-actions" style={{ marginTop: '20px' }}><button type="button" className="btn-cancel" onClick={() => setModalPagoOrden(null)}>Cancelar</button><button type="submit" className="btn-primary" disabled={cajasPagoOrden.length === 0}>Confirmar Pago</button></div></form></div></div>)}
        </div>
    );
};




// ===== COMPONENTE CUENTAS CORRIENTES =====
const CuentasCorrientes = ({ usuario }) => {
    const location = useLocation();
    const [clientesConDeuda, setClientesConDeuda] = useState([]);
    const [todosLosClientes, setTodosLosClientes] = useState([]);
    const [busquedaCliente, setBusquedaCliente] = useState("");
    const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
    const [cuentasDelCliente, setCuentasDelCliente] = useState([]);
    const [mostrarTodasLasOrdenes, setMostrarTodasLasOrdenes] = useState(false);
    const [manualItemDesc, setManualItemDesc] = useState("");
    const [manualItemPrecio, setManualItemPrecio] = useState("");
    const [ordenVisualizar, setOrdenVisualizar] = useState(null);
    const [detallesOrdenVis, setDetallesOrdenVis] = useState({ sellos: [], trabajos: [] });
    const [movimientosCuenta, setMovimientosCuenta] = useState([]);

    const [modalDetalleCuenta, setModalDetalleCuenta] = useState(null);
    const [itemsDeCuenta, setItemsDeCuenta] = useState([]);

    const [filtroEstadoCuenta, setFiltroEstadoCuenta] = useState('Todos');
    const [mostrarClientesSinDeuda, setMostrarClientesSinDeuda] = useState(false);

    const [showModalNuevaCuenta, setShowModalNuevaCuenta] = useState(false);
    const [stepModal, setStepModal] = useState(1);
    const [clienteParaCuenta, setClienteParaCuenta] = useState(null);
    const [modalCobro, setModalCobro] = useState(null);

    const [ordenes, setOrdenes] = useState([]);
    const [facturas, setFacturas] = useState([]);
    const [productos, setProductos] = useState([]);
    const [cajasAbiertas, setCajasAbiertas] = useState([]);
    const [config, setConfig] = useState({});

    const [itemsSeleccionados, setItemsSeleccionados] = useState([]);
    const [itemsManual, setItemsManual] = useState([]);
    const [filtroTipoItem, setFiltroTipoItem] = useState('orden');
    const [filtroOrdenes, setFiltroOrdenes] = useState("");
    const [formNuevaCuenta, setFormNuevaCuenta] = useState({ nombre_cuenta: '', descripcion: '', fecha_vencimiento: '', observaciones: '' });

    const [montoCobro, setMontoCobro] = useState("");
    const [cajaDestino, setCajaDestino] = useState("");
    const [metodoCobro, setMetodoCobro] = useState("Efectivo");

    useEffect(() => {
        cargarClientesConDeuda();
        cargarDatosAux();
    }, [usuario.id]);

    const cargarClientesConDeuda = () => {
        const endpoint = mostrarClientesSinDeuda
            ? `${API_URL}/cuentas-personales/clientes-todos`
            : `${API_URL}/cuentas-personales/clientes-con-deuda`;
        axios.get(endpoint).then(res => setClientesConDeuda(res.data)).catch(console.error);
    };

    useEffect(() => {
        cargarClientesConDeuda();
    }, [mostrarClientesSinDeuda]);

    const verOrdenCompleta = async (orden, e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }

        try {
            const [resSellos, resTrabajos] = await Promise.all([
                axios.get(`${API_URL}/ordenes/${orden.id}/sellos`),
                axios.get(`${API_URL}/ordenes/${orden.id}/trabajos`)
            ]);

            setDetallesOrdenVis({
                sellos: resSellos.data || [],
                trabajos: resTrabajos.data || []
            });
            setOrdenVisualizar(orden);
        } catch (error) {
            console.error(error);
            Swal.fire('Error', 'No se pudieron cargar los detalles de la orden', 'error');
        }
    };

    const actualizarItemLista = (tipo, id, campo, valor) => {
        const val = parseFloat(valor) || 0;

        if (tipo === 'manual') {
            setItemsManual(itemsManual.map(i => i.id === id ? { ...i, [campo]: val } : i));
        } else {
            setItemsSeleccionados(itemsSeleccionados.map(i => i.id === id && i.tipo === tipo ? { ...i, [campo]: val } : i));
        }
    };


    const cargarDatosAux = () => {
        axios.get(`${API_URL}/clientes`).then(r => setTodosLosClientes(r.data));
        axios.get(`${API_URL}/ordenes`).then(res => setOrdenes(res.data));
        axios.get(`${API_URL}/historial?tipo=factura`).then(res => setFacturas(res.data.filter(f => !f.es_presupuesto)));
        axios.get(`${API_URL}/productos`).then(res => setProductos(res.data));
        axios.get(`${API_URL}/configuracion`).then(res => setConfig(res.data || {})).catch(() => setConfig({}));
        axios.get(`${API_URL}/cajas/estado`).then(res => {
            const abiertas = res.data.filter(c => c.sesion_id);
            setCajasAbiertas(abiertas);
            if (abiertas.length > 0) setCajaDestino(abiertas[0].id);
        });
    };

    useEffect(() => {
        if (location.state?.clienteId && todosLosClientes.length > 0) {
            const cliente = todosLosClientes.find(c => c.id === location.state.clienteId);
            if (cliente) {
                axios.get(`${API_URL}/cuentas-personales/cliente/${location.state.clienteId}`)
                    .then(async res => {
                        if (res.data && res.data.length > 0) {
                            const clienteConDeuda = {
                                cliente_id: cliente.id,
                                cliente_nombre: cliente.nombre,
                                cliente_apellido: cliente.apellido,
                                total_deuda: res.data.reduce((sum, c) => sum + parseFloat(c.saldo_pendiente), 0)
                            };

                            setClienteSeleccionado(clienteConDeuda);
                            setCuentasDelCliente(res.data);

                            if (location.state.cuentaId) {
                                const cuentaEncontrada = res.data.find(c => c.id === location.state.cuentaId);
                                if (cuentaEncontrada) {
                                    setTimeout(() => verDetalleItem(cuentaEncontrada), 300);
                                } else {
                                    Swal.fire('No encontrada', 'No se pudo encontrar la cuenta corriente', 'error');
                                }
                            }
                            else if (location.state.facturaId) {
                                let cuentaEncontrada = null;

                                for (const cuenta of res.data) {
                                    try {
                                        const itemsRes = await axios.get(`${API_URL}/cuentas-personales/${cuenta.id}/items`);
                                        const tieneFactura = itemsRes.data.find(item =>
                                            item.tipo_item === 'factura' && item.referencia_id === location.state.facturaId
                                        );

                                        if (tieneFactura) {
                                            cuentaEncontrada = cuenta;
                                            break;
                                        }
                                    } catch (err) {
                                        console.error('Error buscando items:', err);
                                    }
                                }

                                if (cuentaEncontrada) {
                                    setTimeout(() => verDetalleItem(cuentaEncontrada), 300);
                                } else {
                                    Swal.fire({
                                        icon: 'info',
                                        title: 'Factura no encontrada en cuenta corriente',
                                        text: 'La factura podría haber sido pagada al contado',
                                        timer: 2000
                                    });
                                }
                            }
                        } else {
                            Swal.fire('Sin cuentas', 'Este cliente no tiene cuentas corrientes activas', 'info');
                        }
                    })
                    .catch(err => {
                        console.error(err);
                        Swal.fire('Error', 'No se pudo cargar la cuenta del cliente', 'error');
                    });
            }
            window.history.replaceState({}, document.title);
        }
    }, [location.state, todosLosClientes]);

    const abrirClienteDetalle = (cliente) => {
        setClienteSeleccionado(cliente);
        axios.get(`${API_URL}/cuentas-personales/cliente/${cliente.cliente_id}`).then(res => setCuentasDelCliente(res.data));
    };

    const volverALista = () => {
        setClienteSeleccionado(null);
        setCuentasDelCliente([]);
        cargarClientesConDeuda();
    };

    const verDetalleItem = async (cuenta) => {
        if (cuenta.tipo_origen === 'FACTURA') {
            const fac = facturas.find(f => f.id === cuenta.id);
            if (fac && fac.ruta_pdf) window.open(`${API_URL}/docs/${fac.ruta_pdf}`, '_blank');
            else Swal.fire('Info', 'PDF no encontrado', 'info');
        } else {
            setModalDetalleCuenta(cuenta);
            try {
                const resItems = await axios.get(`${API_URL}/cuentas-personales/${cuenta.id}/items`);
                setItemsDeCuenta(resItems.data);

                const resMovs = await axios.get(`${API_URL}/cuentas-personales/${cuenta.id}/movimientos`);
                setMovimientosCuenta(resMovs.data);
            } catch (error) { console.error(error); }
        }
    };

    const eliminarItemDeCuenta = async (itemId) => {
        const r = await Swal.fire({ title: '¿Borrar ítem?', text: "Se descontará del saldo total.", icon: 'warning', showCancelButton: true, confirmButtonText: 'Sí, borrar' });
        if (r.isConfirmed) {
            try {
                await axios.delete(`${API_URL}/cuentas-personales/item/${itemId}`);
                const res = await axios.get(`${API_URL}/cuentas-personales/${modalDetalleCuenta.id}/items`);
                setItemsDeCuenta(res.data);
                abrirClienteDetalle(clienteSeleccionado);
            } catch (error) { Swal.fire('Error', 'No se pudo borrar', 'error'); }
        }
    };

    const agregarOrdenALista = (o) => agregarItemGen('orden', o, 'id', `Orden #${o.id} - ${o.trabajo_titulo}`, 'saldo_pendiente');
    const agregarFacturaALista = (f) => agregarItemGen('factura', f, 'id', `Factura #${f.nro_comprobante}`, 'importe_total');
    const agregarProductoALista = (p) => agregarItemGen('producto', p, 'id', p.nombre, 'precio');

    const agregarItemManual = (e) => {
        e.preventDefault();

        if (!manualItemDesc || !manualItemPrecio) {
            return Swal.fire('Datos incompletos', 'Ingresa descripción y precio.', 'warning');
        }

        setItemsManual([...itemsManual, {
            id: Date.now(),
            nombre: manualItemDesc,
            precio: parseFloat(manualItemPrecio),
            cantidad: 1,
            tipo: 'manual'
        }]);

        setManualItemDesc("");
        setManualItemPrecio("");
    };

    const actualizarCantidad = (tipo, id, cantidad) => {
        const cant = parseInt(cantidad) || 1;
        if (cant < 1) return;

        if (tipo === 'manual') {
            setItemsManual(itemsManual.map(i => i.id === id ? { ...i, cantidad: cant } : i));
        } else {
            setItemsSeleccionados(itemsSeleccionados.map(i => i.id === id && i.tipo === tipo ? { ...i, cantidad: cant } : i));
        }
    };

    const eliminarItem = (tipo, id) => {
        if (tipo === 'manual') {
            setItemsManual(itemsManual.filter(i => i.id !== id));
        } else {
            setItemsSeleccionados(itemsSeleccionados.filter(i => !(i.id === id && i.tipo === tipo)));
        }
    };

    const calcularMontoTotal = () => {
        const total1 = itemsSeleccionados.reduce((sum, item) => sum + (item.precio * item.cantidad), 0);
        const total2 = itemsManual.reduce((sum, item) => sum + (item.precio * item.cantidad), 0);
        return total1 + total2;
    };

    const agregarItemGen = (tipo, obj, idKey, nombreDisplay, precioKey) => {
        const yaExiste = itemsSeleccionados.some(i => i.tipo === tipo && i.id === obj[idKey]);
        if (!yaExiste) setItemsSeleccionados([...itemsSeleccionados, { tipo, id: obj[idKey], nombre: nombreDisplay, precio: parseFloat(obj[precioKey]) || 0, cantidad: 1 }]);
    };

    const iniciarCobro = (cuenta) => {
        setModalCobro({
            ...cuenta,
            saldo_pendiente: parseFloat(cuenta.saldo_actual)
        });
        setMontoCobro("");
    };

    const confirmarCobro = async (e) => {
        e.preventDefault();
        const monto = parseFloat(montoCobro);
        if (!monto || monto <= 0) return Swal.fire('Error', 'Monto inválido', 'warning');
        if (!cajaDestino) return Swal.fire('Error', 'No hay caja abierta', 'warning');

        const saldoPendiente = parseFloat(modalCobro.saldo_actual);
        if (monto > saldoPendiente) {
            return Swal.fire({
                title: 'Error',
                text: "El monto no puede ser mayor al saldo pendiente ($${saldoPendiente.toFixed(2)})",
                icon: 'warning',
                customClass: {
                    container: 'swal-high-zindex'
                }
            });
        }

        try {
            await axios.post(`${API_URL}/cuentas-personales/cobrar`, {
                tipo_origen: modalCobro.tipo_origen || 'CUENTA',
                id_referencia: modalCobro.id,
                monto: monto,
                caja_id: cajaDestino,
                metodo_pago: metodoCobro,
                usuario: usuario.nombre,
                cliente_nombre: `${clienteSeleccionado.nombre} ${clienteSeleccionado.apellido}`
            });

            Swal.fire('Éxito', 'Pago registrado', 'success');
            setModalCobro(null);

            abrirClienteDetalle(clienteSeleccionado);

            if (modalDetalleCuenta && modalDetalleCuenta.id === modalCobro.id) {
                const resMovs = await axios.get(`${API_URL}/cuentas-personales/${modalCobro.id}/movimientos`);
                setMovimientosCuenta(resMovs.data);
                setModalDetalleCuenta(prev => ({
                    ...prev,
                    saldo_actual: prev.saldo_actual - monto
                }));
            }

        } catch (err) { Swal.fire('Error', 'No se pudo procesar', 'error'); }
    };

    const eliminarCuenta = async (c) => {
        let textoAdvertencia = "Se eliminará la cuenta y las órdenes vinculadas volverán a tener su deuda original.";
        let textoTitulo = '¿Eliminar cuenta definitivamente?';

        if (c.tipo_origen === 'FACTURA') {
            textoTitulo = '⚠️ Quitar Factura';
            textoAdvertencia = "La factura volverá a estar pendiente de cobro.";
        }

        const r = await Swal.fire({
            title: textoTitulo,
            text: textoAdvertencia,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: 'Sí, eliminar y restaurar',
            cancelButtonText: 'Cancelar'
        });

        if (r.isConfirmed) {
            try {
                // CAMBIO CLAVE: Usamos DELETE para disparar la restauración
                await axios.delete(`${API_URL}/cuentas-personales/${c.id}`);
                Swal.fire('Eliminado', 'Cuenta eliminada y saldos restaurados.', 'success');

                // Recargar tablas
                cargarClientesConDeuda();
                if (clienteSeleccionado) {
                    abrirClienteDetalle(clienteSeleccionado);
                }
            } catch (error) {
                console.error(error);
                Swal.fire('Error', error.response?.data?.error || 'Error al eliminar', 'error');
            }
        }
    };

    const getColorEstado = (estado) => {
        switch (estado) {
            case 'ABIERTO': return '#ef5350';
            case 'PARCIAL': return '#ffa726';
            case 'CERRADO': return '#66bb6a';
            case 'ELIMINADO': return '#9e9e9e';
            default: return '#999';
        }
    };

    const clientesFiltrados = clientesConDeuda.filter(c => {
        const nombre = `${c.nombre || ''} ${c.apellido || ''}`.toLowerCase();
        return nombre.includes(busquedaCliente.toLowerCase());
    });

    // MODAL NUEVA CUENTA 
    const abrirModalNuevaCuenta = () => {
        setItemsSeleccionados([]);
        setItemsManual([]);
        setFormNuevaCuenta({ nombre_cuenta: '', descripcion: '', fecha_vencimiento: '', observaciones: '' });
        setClienteParaCuenta(null);
        setStepModal(1);
        setFiltroOrdenes("");
        setShowModalNuevaCuenta(true);
    };

    const seleccionarClienteParaCuenta = (c) => {
        setClienteParaCuenta(c);
        setStepModal(2);

        setFormNuevaCuenta({
            nombre_cuenta: `${c.nombre} ${c.apellido || ''}`.trim(),
            descripcion: '',
            fecha_vencimiento: '',
            observaciones: ''
        });

        setMostrarTodasLasOrdenes(false);
        setFiltroOrdenes("");
    };

    const crearCuenta = async (e) => {
        e.preventDefault();
        const itemsFinal = [...itemsSeleccionados, ...itemsManual.map(i => ({ ...i, tipo: 'manual' }))];

        if (itemsFinal.length === 0) return Swal.fire('Error', 'Agrega al menos un ítem', 'warning');
        if (!clienteParaCuenta) return Swal.fire('Error', 'No hay cliente seleccionado', 'error');

        try {
            await axios.post(`${API_URL}/cuentas-personales`, {
                usuario_id: usuario.id,
                cliente_id: clienteParaCuenta.id,
                ...formNuevaCuenta,
                items: itemsFinal
            });
            Swal.fire('Creada', 'Cuenta corriente creada', 'success');
            setShowModalNuevaCuenta(false);
            cargarDatosAux();
            cargarClientesConDeuda();

            abrirClienteDetalle({ cliente_id: clienteParaCuenta.id, nombre: clienteParaCuenta.nombre, apellido: clienteParaCuenta.apellido });

        } catch (e) { Swal.fire('Error', e.message, 'error'); }
    };

    // ===== RENDER NIVEL 1: LISTA DE CLIENTES =====
    if (!clienteSeleccionado) {
        return (
            <div className="module-container fade-in">
                <div className="module-header">
                    <h1 style={{ margin: 0 }}><FaClipboardList /> Cuentas Corrientes</h1>
                    <button className="btn-primary" onClick={abrirModalNuevaCuenta}>
                        <FaPlus /> Nueva Cuenta
                    </button>
                </div>

                {/* Búsqueda */}
                <div style={{ background: 'white', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #ddd' }}>
                    <input
                        className="form-input"
                        placeholder="🔍 Buscar cliente..."
                        value={busquedaCliente}
                        onChange={e => setBusquedaCliente(e.target.value)}
                    />
                </div>

                {/* Filtros de Vista */}
                <div className="filter-group" style={{ marginBottom: '20px' }}>
                    <button
                        className={`filter-btn ${!mostrarClientesSinDeuda ? 'active' : ''}`}
                        onClick={() => setMostrarClientesSinDeuda(false)}
                    >
                        Con Deuda Pendiente
                    </button>
                    <button
                        className={`filter-btn ${mostrarClientesSinDeuda ? 'active' : ''}`}
                        onClick={() => setMostrarClientesSinDeuda(true)}
                    >
                        Histórico Completo
                    </button>
                </div>

                {/* Tabla de clientes */}
                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Cliente</th>
                                <th>Cuentas</th>
                                <th>Saldo Total</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {clientesFiltrados.map(c => (
                                <tr key={c.cliente_id} onClick={() => abrirClienteDetalle(c)} style={{ cursor: 'pointer' }}>
                                    <td style={{ fontWeight: 'bold' }}>{`${c.nombre || ''} ${c.apellido || ''}`.trim()}</td>
                                    <td>{c.cantidad_cuentas}</td>
                                    <td style={{ color: '#d32f2f', fontWeight: 'bold' }}>${parseFloat(c.saldo_total).toFixed(2)}</td>
                                    <td style={{ textAlign: 'center' }}>
                                        <button className="action-btn" onClick={(e) => { e.stopPropagation(); abrirClienteDetalle(c); }} style={{ color: '#1976d2' }}>
                                            <FaEye /> Ver
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {clientesFiltrados.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '40px', color: '#999', fontSize: '1.1rem' }}>
                        <FaWallet size={50} style={{ opacity: 0.3, marginBottom: '20px', display: 'block' }} />
                        No hay clientes con cuentas pendientes
                    </div>
                )}

                {/* ===== MODAL NUEVA CUENTA ===== */}
                {showModalNuevaCuenta && (
                    <div className="modal-overlay">
                        <div className="modal-content" style={{ maxWidth: '900px', maxHeight: '90vh', overflow: 'auto' }}>

                            {/* --- PASO 1: BUSCAR Y SELECCIONAR CLIENTE --- */}
                            {stepModal === 1 && (
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
                                        <h2 style={{ margin: 0 }}>Seleccionar Cliente</h2>
                                        <button onClick={() => setShowModalNuevaCuenta(false)} className="modal-close-header">&times;</button>
                                    </div>

                                    <input
                                        className="form-input"
                                        placeholder="🔍 Buscar por nombre o DNI/CUIT..."
                                        autoFocus
                                        value={filtroOrdenes}
                                        onChange={e => setFiltroOrdenes(e.target.value)}
                                    />

                                    <div style={{ marginTop: '15px', maxHeight: '400px', overflowY: 'auto', border: '1px solid #eee', borderRadius: '5px' }}>
                                        {todosLosClientes
                                            .filter(c => (c.nombre + ' ' + c.apellido + (c.cuit || '')).toLowerCase().includes(filtroOrdenes.toLowerCase()))
                                            .slice(0, 50)
                                            .map(c => (
                                                <div key={c.id} onClick={() => seleccionarClienteParaCuenta(c)}
                                                    style={{ padding: '12px', borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'white' }}>
                                                    <div>
                                                        <div style={{ fontWeight: 'bold' }}>{c.nombre} {c.apellido}</div>
                                                        <div style={{ fontSize: '0.85rem', color: '#666' }}>{c.cuit || c.numero_doc || 'Sin Doc.'}</div>
                                                    </div>
                                                    <button className="btn-secondary" style={{ padding: '5px 15px' }}>Seleccionar</button>
                                                </div>
                                            ))
                                        }
                                    </div>
                                </div>
                            )}

                            {/* --- PASO 2: FORMULARIO DE CARGA --- */}
                            {stepModal === 2 && (
                                <form onSubmit={crearCuenta}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px solid #eee', paddingBottom: '10px' }}>
                                        <div>
                                            <h2 style={{ margin: 0 }}>Nueva Cuenta: {clienteParaCuenta?.nombre}</h2>
                                            <small style={{ color: '#666' }}>Agrega ítems a la deuda</small>
                                        </div>
                                        <button type="button" onClick={() => setShowModalNuevaCuenta(false)} className="modal-close-header">&times;</button>
                                    </div>

                                    <div className="row">
                                        <div className="col">
                                            <label className="form-label">Vencimiento (Opcional)</label>
                                            <input type="date" className="form-input" value={formNuevaCuenta.fecha_vencimiento} onChange={e => setFormNuevaCuenta({ ...formNuevaCuenta, fecha_vencimiento: e.target.value })} />
                                        </div>
                                    </div>
                                    <div className="form-group"><label>Descripción / Notas</label><textarea className="form-textarea" value={formNuevaCuenta.descripcion} onChange={e => setFormNuevaCuenta({ ...formNuevaCuenta, descripcion: e.target.value })} /></div>

                                    {/* TABS SELECCIÓN */}
                                    <div className="modal-tabs">
                                        {['orden', 'producto', 'manual'].map(t => (<div key={t} className={`modal-tab ${filtroTipoItem === t ? 'active' : ''}`} onClick={() => setFiltroTipoItem(t)} style={{ textTransform: 'capitalize' }}>{t}</div>))}
                                    </div>

                                    {/* ÁREA DE BÚSQUEDA / INGRESO */}
                                    <div style={{ background: '#f5f5f5', padding: '10px', height: '180px', overflowY: 'auto', marginBottom: '15px', border: '1px solid #ddd', borderRadius: '5px' }}>

                                        {filtroTipoItem === 'orden' && (
                                            <>
                                                <input className="form-input" placeholder="Buscar orden..." onChange={e => setFiltroOrdenes(e.target.value)} style={{ marginBottom: '5px' }} autoFocus />
                                                {ordenes.filter(o => {
                                                    if (!clienteParaCuenta) return false;
                                                    const txt = filtroOrdenes.toLowerCase();
                                                    const match = (o.cliente_nombre + o.trabajo_titulo + o.id).toLowerCase().includes(txt);
                                                    const tieneDeuda = parseFloat(o.saldo_pendiente || 0) > 0.01; // Solo con saldo positivo real
                                                    const estadoNorm = (o.estado || '').toUpperCase();
                                                    const estadoValido = ['PENDIENTE', 'EN PROCESO', 'TERMINADO', 'ENTREGADO'].includes(estadoNorm);

                                                    // --- CORRECCIÓN: FILTRO ANTI-DUPLICADOS ---
                                                    // Verifica si la orden YA está en la lista de items seleccionados abajo
                                                    const yaSeleccionada = itemsSeleccionados.some(i => i.tipo === 'orden' && i.id === o.id);

                                                    return tieneDeuda && estadoValido && !yaSeleccionada && (mostrarTodasLasOrdenes ? match : (o.cliente_id === clienteParaCuenta.id && match));
                                                }).map(o => (
                                                    <div key={o.id} style={{ padding: '8px', borderBottom: '1px solid #ccc', background: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <div style={{ cursor: 'pointer', flex: 1 }} onClick={() => agregarOrdenALista(o)}>
                                                            <span style={{ fontWeight: 'bold' }}>#{o.id}</span> {o.trabajo_titulo} <span style={{ color: '#2e7d32', fontWeight: 'bold' }}>${parseFloat(o.saldo_pendiente || 0).toFixed(2)}</span>
                                                        </div>

                                                        {/* BOTÓN VER (CORREGIDO) */}
                                                        <button
                                                            type="button"
                                                            onClick={(e) => verOrdenCompleta(o, e)}
                                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#1976d2', padding: '5px', marginRight: '5px' }}
                                                            title="Ver Detalle Completo"
                                                        >
                                                            <FaEye />
                                                        </button>

                                                        <button type="button" onClick={() => agregarOrdenALista(o)} style={{ marginLeft: '5px', background: '#2e7d32', color: 'white', border: 'none', borderRadius: '4px', padding: '2px 8px', cursor: 'pointer' }}>+</button>
                                                    </div>
                                                ))}
                                                {ordenes.filter(o => o.cliente_id === clienteParaCuenta?.id && parseFloat(o.saldo_pendiente) > 0.01).length === 0 && (
                                                    <div style={{ padding: '10px', color: '#666', fontStyle: 'italic' }}>No hay órdenes pendientes para este cliente.</div>
                                                )}
                                            </>
                                        )}

                                        {filtroTipoItem === 'producto' && (
                                            <>
                                                <input className="form-input" placeholder="Buscar producto..." onChange={e => setFiltroOrdenes(e.target.value)} style={{ marginBottom: '5px' }} />
                                                {productos.filter(p => p.nombre.toLowerCase().includes(filtroOrdenes.toLowerCase())).map(p => (
                                                    <div key={p.id} onClick={() => agregarProductoALista(p)} style={{ padding: '8px', cursor: 'pointer', borderBottom: '1px solid #ccc', background: 'white', display: 'flex', justifyContent: 'space-between' }}>
                                                        <span>{p.nombre}</span>
                                                        <strong>${p.precio}</strong>
                                                    </div>
                                                ))}
                                            </>
                                        )}

                                        {filtroTipoItem === 'manual' && (
                                            <div style={{ display: 'flex', gap: '5px', marginTop: '10px' }}>
                                                <input className="form-input" placeholder="Descripción" value={manualItemDesc} onChange={e => setManualItemDesc(e.target.value)} style={{ flex: 2 }} />
                                                <input type="number" className="form-input" placeholder="$ Precio" value={manualItemPrecio} onChange={e => setManualItemPrecio(e.target.value)} style={{ flex: 1 }} />
                                                <button type="button" onClick={agregarItemManual} className="btn-primary" style={{ padding: '0 15px' }}><FaPlus /></button>
                                            </div>
                                        )}
                                    </div>

                                    {/* LISTA DE ÍTEMS AGREGADOS (CORREGIDA) */}
                                    <h4 style={{ borderBottom: '2px solid #eee', paddingBottom: '5px', marginBottom: '10px' }}>Ítems Seleccionados</h4>
                                    <div style={{ maxHeight: '200px', overflowY: 'auto', marginBottom: '20px' }}>
                                        <table style={{ width: '100%', fontSize: '0.9rem', borderCollapse: 'collapse' }}>
                                            <thead>
                                                <tr style={{ background: '#f9f9f9', color: '#666' }}>
                                                    <th style={{ textAlign: 'left', padding: '8px' }}>Ítem</th>
                                                    <th style={{ width: '60px', padding: '8px' }}>Cant.</th>
                                                    <th style={{ width: '80px', padding: '8px' }}>Precio Unit.</th>
                                                    <th style={{ width: '80px', padding: '8px' }}>Subtotal</th>
                                                    <th style={{ width: '60px' }}></th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {[...itemsSeleccionados, ...itemsManual].map((item, idx) => {
                                                    const esOrden = item.tipo === 'orden';
                                                    const key = `${item.tipo}-${item.id}`;
                                                    return (
                                                        <tr key={key} style={{ borderBottom: '1px solid #eee' }}>
                                                            <td style={{ padding: '8px' }}>
                                                                {esOrden && <span style={{ fontSize: '0.7rem', background: '#e3f2fd', color: '#0d47a1', padding: '2px 4px', borderRadius: '3px', marginRight: '5px' }}>ORDEN</span>}
                                                                {item.nombre}
                                                            </td>
                                                            <td style={{ padding: '8px' }}>
                                                                {esOrden ? (
                                                                    <div style={{ textAlign: 'center', fontWeight: 'bold' }}>{item.cantidad}</div>
                                                                ) : (
                                                                    <input type="number" value={item.cantidad} onChange={e => actualizarItemLista(item.tipo, item.id, 'cantidad', e.target.value)} style={{ width: '50px', padding: '3px', border: '1px solid #ddd', borderRadius: '4px', textAlign: 'center' }} />
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '8px' }}>
                                                                {esOrden ? (
                                                                    <div style={{ textAlign: 'right' }}>${item.precio}</div>
                                                                ) : (
                                                                    <input type="number" value={item.precio} onChange={e => actualizarItemLista(item.tipo, item.id, 'precio', e.target.value)} style={{ width: '70px', padding: '3px', border: '1px solid #ddd', borderRadius: '4px', textAlign: 'right' }} />
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '8px', fontWeight: 'bold', textAlign: 'right' }}>
                                                                ${(item.precio * item.cantidad).toFixed(2)}
                                                            </td>
                                                            <td style={{ textAlign: 'center', padding: '8px' }}>
                                                                <button type="button" onClick={() => eliminarItem(item.tipo, item.id)} style={{ border: 'none', background: 'none', color: '#d32f2f', cursor: 'pointer' }} title="Quitar"><FaTrash /></button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                            <tfoot>
                                                <tr style={{ background: '#e3f2fd' }}>
                                                    <td colSpan="3" style={{ textAlign: 'right', padding: '10px', fontWeight: 'bold', color: '#0d47a1' }}>TOTAL:</td>
                                                    <td style={{ textAlign: 'right', padding: '10px', fontWeight: 'bold', color: '#0d47a1', fontSize: '1.1rem' }}>${calcularMontoTotal().toFixed(2)}</td>
                                                    <td></td>
                                                </tr>
                                            </tfoot>
                                        </table>
                                    </div>

                                    <div className="modal-actions">
                                        <button type="button" className="btn-secondary" onClick={() => setStepModal(1)}>Atrás</button>
                                        <button type="button" className="btn-cancel" onClick={() => setShowModalNuevaCuenta(false)}>Cancelar</button>
                                        <button type="submit" className="btn-primary">Confirmar Cuenta</button>
                                    </div>
                                </form>
                            )}

                        </div>
                    </div>
                )}
            </div>
        );
    }

    // ===== RENDER NIVEL 2: DETALLE DEL CLIENTE =====

    const cuentasFiltradas = cuentasDelCliente.filter(c => {
        if (filtroEstadoCuenta === 'Todos') return c.estado !== 'ELIMINADO';
        if (filtroEstadoCuenta === 'ELIMINADO') return c.estado === 'ELIMINADO';
        return c.estado === filtroEstadoCuenta;
    });

    return (
        <div>
            <div className="module-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button onClick={volverALista} style={{ background: 'none', border: 'none', color: '#0d47a1', cursor: 'pointer', fontSize: '1.5rem' }}>←</button>
                    <h1 style={{ margin: 0 }}>Cuentas de {`${clienteSeleccionado.nombre || ''} ${clienteSeleccionado.apellido || ''}`.trim()}</h1>
                </div>
            </div>

            {/* Filtros de Estado */}
            <div className="filter-group" style={{ marginBottom: '20px' }}>
                <button
                    className={`filter-btn ${filtroEstadoCuenta === 'Todos' ? 'active' : ''}`}
                    onClick={() => setFiltroEstadoCuenta('Todos')}
                >
                    Todas
                </button>
                <button
                    className={`filter-btn ${filtroEstadoCuenta === 'ABIERTO' ? 'active' : ''}`}
                    onClick={() => setFiltroEstadoCuenta('ABIERTO')}
                    style={{ background: filtroEstadoCuenta === 'ABIERTO' ? '#ef5350' : undefined }}
                >
                    Abiertas
                </button>
                <button
                    className={`filter-btn ${filtroEstadoCuenta === 'PARCIAL' ? 'active' : ''}`}
                    onClick={() => setFiltroEstadoCuenta('PARCIAL')}
                    style={{ background: filtroEstadoCuenta === 'PARCIAL' ? '#ffa726' : undefined }}
                >
                    Parciales
                </button>
                <button
                    className={`filter-btn ${filtroEstadoCuenta === 'CERRADO' ? 'active' : ''}`}
                    onClick={() => setFiltroEstadoCuenta('CERRADO')}
                    style={{ background: filtroEstadoCuenta === 'CERRADO' ? '#66bb6a' : undefined }}
                >
                    Cerradas
                </button>
                <button
                    className={`filter-btn ${filtroEstadoCuenta === 'ELIMINADO' ? 'active' : ''}`}
                    onClick={() => setFiltroEstadoCuenta('ELIMINADO')}
                    style={{ background: filtroEstadoCuenta === 'ELIMINADO' ? '#9e9e9e' : undefined, color: filtroEstadoCuenta === 'ELIMINADO' ? 'white' : undefined }}
                >
                    <FaTrash /> Eliminadas
                </button>
            </div>

            {/* Tabla de cuentas del cliente */}
            <div className="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Cuenta</th>
                            <th>Descripción</th>
                            <th>Monto</th>
                            <th>Saldo</th>
                            <th>Estado</th>
                            <th>Vencimiento</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {cuentasFiltradas.map(c => (
                            <tr
                                key={`${c.tipo_origen}-${c.id}`}
                                onClick={() => verDetalleItem(c)}
                                style={{ cursor: 'pointer' }}
                            >
                                <td style={{ fontWeight: 'bold' }}>{c.nombre_cuenta || `Cuenta #${c.id}`}</td>
                                <td>{c.descripcion || '-'}</td>
                                <td>${parseFloat(c.monto_inicial).toFixed(2)}</td>
                                <td style={{ color: '#d32f2f', fontWeight: 'bold' }}>${parseFloat(c.saldo_actual).toFixed(2)}</td>
                                <td>
                                    <span style={{ background: getColorEstado(c.estado), color: 'white', padding: '4px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                        {c.estado}
                                    </span>
                                </td>
                                <td>{c.fecha_vencimiento ? formatDate(c.fecha_vencimiento) : '-'}</td>
                                <td style={{ textAlign: 'center', display: 'flex', gap: '8px', justifyContent: 'center' }}>
                                    {parseFloat(c.saldo_actual) > 0 && c.estado !== 'ELIMINADO' && (
                                        <button
                                            className="btn-primary"
                                            style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                                            onClick={(e) => { e.stopPropagation(); iniciarCobro(c); }}
                                        >
                                            <FaHandHoldingUsd /> Abono
                                        </button>
                                    )}
                                    <button className="action-btn" style={{ color: '#1976d2' }}>
                                        <FaHistory />
                                    </button>
                                    <button
                                        className="action-btn"
                                        onClick={(e) => { e.stopPropagation(); eliminarCuenta(c); }}
                                        style={{ color: '#d32f2f' }}
                                    >
                                        <FaTrash />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>


            {/* ===== MODAL NUEVA CUENTA  ===== */}
            {showModalNuevaCuenta && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '900px', maxHeight: '90vh', overflow: 'auto' }}>

                        {/* ---  BUSCAR Y SELECCIONAR CLIENTE --- */}
                        {stepModal === 1 && (
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
                                    <h2 style={{ margin: 0 }}>Seleccionar Cliente</h2>
                                    <button onClick={() => setShowModalNuevaCuenta(false)} className="modal-close-header">&times;</button>
                                </div>

                                <input
                                    className="form-input"
                                    placeholder="🔍 Buscar por nombre o DNI/CUIT..."
                                    autoFocus
                                    value={filtroOrdenes}
                                    onChange={e => setFiltroOrdenes(e.target.value)}
                                />

                                <div style={{ marginTop: '15px', maxHeight: '400px', overflowY: 'auto', border: '1px solid #eee', borderRadius: '5px' }}>
                                    {todosLosClientes
                                        .filter(c => (c.nombre + ' ' + c.apellido + (c.cuit || '')).toLowerCase().includes(filtroOrdenes.toLowerCase()))
                                        .slice(0, 50)
                                        .map(c => (
                                            <div key={c.id} onClick={() => seleccionarClienteParaCuenta(c)}
                                                style={{ padding: '12px', borderBottom: '1px solid #eee', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'white' }}>
                                                <div>
                                                    <div style={{ fontWeight: 'bold' }}>{c.nombre} {c.apellido}</div>
                                                    <div style={{ fontSize: '0.85rem', color: '#666' }}>{c.cuit || c.numero_doc || 'Sin Doc.'}</div>
                                                </div>
                                                <button className="btn-secondary" style={{ padding: '5px 15px' }}>Seleccionar</button>
                                            </div>
                                        ))
                                    }
                                </div>
                            </div>
                        )}

                        {/* ---  FORMULARIO DE CARGA --- */}
                        {stepModal === 2 && (
                            <form onSubmit={crearCuenta}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px solid #eee', paddingBottom: '10px' }}>
                                    <div>
                                        <h2 style={{ margin: 0 }}>Nueva Cuenta: {clienteParaCuenta?.nombre}</h2>
                                        <small style={{ color: '#666' }}>Agrega ítems a la deuda</small>
                                    </div>
                                    <button type="button" onClick={() => setShowModalNuevaCuenta(false)} className="modal-close-header">&times;</button>
                                </div>

                                <div className="row">
                                    <div className="col">
                                        <label className="form-label">Nombre de la Cuenta</label>
                                        <input
                                            className="form-input"
                                            value={formNuevaCuenta.nombre_cuenta}
                                            onChange={e => setFormNuevaCuenta({ ...formNuevaCuenta, nombre_cuenta: e.target.value })}
                                        />
                                    </div>
                                    <div className="col">
                                        <label className="form-label">Vencimiento (Opcional)</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={formNuevaCuenta.fecha_vencimiento}
                                            onChange={e => setFormNuevaCuenta({ ...formNuevaCuenta, fecha_vencimiento: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="form-group"><label>Descripción</label><textarea className="form-input" value={formNuevaCuenta.descripcion} onChange={e => setFormNuevaCuenta({ ...formNuevaCuenta, descripcion: e.target.value })} /></div>

                                <div className="modal-tabs">
                                    {['orden', 'producto', 'manual'].map(t => (<div key={t} className={`modal-tab ${filtroTipoItem === t ? 'active' : ''}`} onClick={() => setFiltroTipoItem(t)} style={{ textTransform: 'capitalize' }}>{t}</div>))}
                                </div>

                                <div style={{ background: '#f5f5f5', padding: '10px', height: '200px', overflowY: 'auto', marginBottom: '10px' }}>

                                    {/* ---  LÓGICA DE SELECCIÓN DE ÓRDENES --- */}
                                    {filtroTipoItem === 'orden' && (
                                        <>
                                            <div style={{ display: 'flex', gap: '5px', marginBottom: '5px' }}>
                                                <input
                                                    className="form-input"
                                                    placeholder={mostrarTodasLasOrdenes ? "🔍 Buscar orden de CUALQUIER cliente..." : `🔍 Buscar orden de ${clienteParaCuenta.nombre}...`}
                                                    value={filtroOrdenes}
                                                    onChange={e => setFiltroOrdenes(e.target.value)}
                                                    style={{ flex: 1 }}
                                                />
                                                <button
                                                    type="button"
                                                    className="btn-light"
                                                    onClick={() => setMostrarTodasLasOrdenes(!mostrarTodasLasOrdenes)}
                                                    style={{ border: '1px solid #ccc', background: mostrarTodasLasOrdenes ? '#bbdefb' : 'white', fontSize: '0.8rem', padding: '0 10px' }}
                                                    title={mostrarTodasLasOrdenes ? "Ver solo de este cliente" : "Buscar de otros clientes"}
                                                >
                                                    {mostrarTodasLasOrdenes ? 'Ver Propias' : 'Buscar Otras'}
                                                </button>
                                            </div>

                                            {ordenes.filter(o => {
                                                const texto = filtroOrdenes.toLowerCase();
                                                const matchTexto = (o.cliente_nombre + o.trabajo_titulo + o.id).toLowerCase().includes(texto);
                                                const tieneDeuda = parseFloat(o.saldo_pendiente || 0) > 0;
                                                const estadoNorm = (o.estado || '').toUpperCase();
                                                const estadoValido = ['PENDIENTE', 'EN PROCESO', 'TERMINADO', 'ENTREGADO'].includes(estadoNorm);

                                                if (mostrarTodasLasOrdenes) {
                                                    return tieneDeuda && estadoValido && matchTexto;
                                                } else {
                                                    return tieneDeuda && estadoValido && o.cliente_id === clienteParaCuenta.id && matchTexto;
                                                }
                                            })
                                                .map(o => (
                                                    <div key={o.id} onClick={() => agregarOrdenALista(o)} style={{ padding: '8px', cursor: 'pointer', borderBottom: '1px solid #ccc', background: 'white', display: 'flex', justifyContent: 'space-between' }}>
                                                        <div>
                                                            <span style={{ fontWeight: 'bold' }}>Orden #{o.id}</span> - {o.trabajo_titulo}
                                                            {mostrarTodasLasOrdenes && <div style={{ fontSize: '0.75rem', color: '#666' }}>Cliente: {o.cliente_nombre}</div>}
                                                        </div>
                                                        <strong style={{ color: '#2e7d32' }}>${parseFloat(o.saldo_pendiente || 0).toFixed(2)}</strong>
                                                    </div>
                                                ))}

                                            {!mostrarTodasLasOrdenes && ordenes.filter(o => {
                                                const estadoNorm = (o.estado || '').toUpperCase();
                                                return o.cliente_id === clienteParaCuenta.id && parseFloat(o.saldo_pendiente || 0) > 0 && ['PENDIENTE', 'EN PROCESO', 'TERMINADO', 'ENTREGADO'].includes(estadoNorm);
                                            }).length === 0 && (
                                                    <div style={{ textAlign: 'center', color: '#999', padding: '20px' }}>Este cliente no tiene órdenes pendientes con saldo.</div>
                                                )}
                                        </>
                                    )}

                                    {filtroTipoItem === 'producto' && (
                                        <>
                                            <input className="form-input" placeholder="Buscar producto..." onChange={e => setFiltroOrdenes(e.target.value)} style={{ marginBottom: '5px' }} />
                                            {productos.filter(p => p.nombre.toLowerCase().includes(filtroOrdenes.toLowerCase()))
                                                .map(p => <div key={p.id} onClick={() => agregarProductoALista(p)} style={{ padding: '5px', cursor: 'pointer', borderBottom: '1px solid #ccc', background: 'white' }}>{p.nombre} (${p.precio})</div>)}
                                        </>
                                    )}
                                    {filtroTipoItem === 'manual' && (
                                        <div style={{ display: 'flex', gap: '5px', marginBottom: '10px' }}>
                                            <input name="manualDesc" className="form-input" placeholder="Descripción" />
                                            <input name="manualPrecio" type="number" className="form-input" placeholder="$" />
                                            <button onClick={agregarItemManual} className="btn-primary">+</button>
                                        </div>
                                    )}
                                </div>

                                <h4>Ítems Agregados: {itemsSeleccionados.length + itemsManual.length}</h4>
                                <div className="modal-actions">
                                    <button type="button" className="btn-secondary" onClick={() => setStepModal(1)}>Atrás</button>
                                    <button type="button" className="btn-cancel" onClick={() => setShowModalNuevaCuenta(false)}>Cancelar</button>
                                    <button type="submit" className="btn-primary">Confirmar Cuenta</button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
            {/* ===== MODAL DE COBRO  ===== */}
            {modalCobro && (
                <div className="modal-overlay" style={{ zIndex: 3000 }}>
                    <div className="modal-content" style={{ maxWidth: '400px' }}>
                        <div style={{ background: '#2e7d32', color: 'white', padding: '15px', borderRadius: '5px 5px 0 0', margin: '-20px -20px 20px -20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0 }}>Cobrar Deuda</h3>
                            <button onClick={() => setModalCobro(null)} style={{ background: 'none', border: 'none', color: 'white', fontSize: '1.5rem', cursor: 'pointer' }}>&times;</button>
                        </div>

                        <div style={{ background: '#f5f5f5', padding: '10px', borderRadius: '5px', marginBottom: '15px', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.9rem', color: '#666' }}>{modalCobro.nombre_cuenta}</div>
                            <div style={{ color: '#d32f2f', fontSize: '1.8rem', fontWeight: 'bold' }}>${(modalCobro.saldo_pendiente || 0).toFixed(2)}</div>
                            <small>Saldo Pendiente</small>
                        </div>

                        <form onSubmit={confirmarCobro}>
                            <label className="form-label">Monto a Cobrar ($)</label>
                            <input
                                type="number"
                                className="form-input"
                                value={montoCobro}
                                onChange={e => setMontoCobro(e.target.value)}
                                autoFocus
                                required
                                min="0.01"
                                step="0.01"
                            />

                            <label className="form-label">Caja Destino</label>
                            <select className="form-input" value={cajaDestino} onChange={e => setCajaDestino(e.target.value)}>
                                {cajasAbiertas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                            </select>
                            {cajasAbiertas.length === 0 && <small style={{ color: 'red', display: 'block', marginTop: '5px' }}>⚠️ Debes tener una caja abierta.</small>}

                            <label className="form-label" style={{ marginTop: '10px' }}>Medio de Pago</label>
                            <select className="form-input" value={metodoCobro} onChange={e => setMetodoCobro(e.target.value)}>
                                <option>Efectivo</option>
                                <option>Débito</option>
                                <option>Crédito</option>
                                <option>Transferencia</option>
                                <option>Cheque</option>
                            </select>

                            <div className="modal-actions" style={{ marginTop: '20px' }}>
                                <button type="button" className="btn-cancel" onClick={() => setModalCobro(null)}>Cancelar</button>
                                <button type="submit" className="btn-primary" disabled={cajasAbiertas.length === 0}>Confirmar Cobro</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ===== MODAL VISUALIZADOR ===== */}
            {modalDetalleCuenta && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto' }}>

                        {/* HEADER: Cliente y Fechas */}
                        <div style={{ borderBottom: '1px solid #eee', paddingBottom: '10px', marginBottom: '15px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                                <div>
                                    <h2 style={{ margin: 0, color: '#0d47a1' }}>{clienteSeleccionado.nombre} {clienteSeleccionado.apellido}</h2>
                                    <h4 style={{ margin: '5px 0 0 0', color: '#555' }}>{modalDetalleCuenta.nombre_cuenta}</h4>
                                </div>
                                <button onClick={() => setModalDetalleCuenta(null)} className="modal-close-header">&times;</button>
                            </div>
                            <div style={{ display: 'flex', gap: '20px', marginTop: '10px', fontSize: '0.85rem', color: '#666' }}>
                                <span>📅 Creado: {formatDate(modalDetalleCuenta.fecha_creacion)}</span>
                                {movimientosCuenta.length > 0 && (
                                    <span>🕒 Último Mov: {formatDate(movimientosCuenta[0].fecha_hora)}</span>
                                )}
                            </div>
                        </div>

                        {/* SECCIÓN 1: ÍTEMS / PRODUCTOS */}
                        <h4 style={{ background: '#f5f5f5', padding: '8px', borderRadius: '4px', margin: '0 0 10px 0' }}>📋 Detalle de Productos / Servicios</h4>
                        <div className="table-container" style={{ maxHeight: '200px', overflowY: 'auto', marginBottom: '20px' }}>
                            <table>
                                <thead><tr><th>Ítem</th><th>Cant.</th><th>Precio</th><th>Subtotal</th><th></th></tr></thead>
                                <tbody>
                                    {itemsDeCuenta.map(item => (
                                        <tr
                                            key={item.id}
                                            onClick={async (e) => {
                                                console.log('Click en item:', item.tipo_item, item);
                                                if (item.tipo_item === 'orden') {
                                                    console.log('Es una orden, referencia_id:', item.referencia_id);
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    try {
                                                        const ordenRes = await axios.get(`${API_URL}/ordenes`);
                                                        console.log('Ordenes disponibles:', ordenRes.data);
                                                        const orden = ordenRes.data.find(o => o.id === item.referencia_id);
                                                        console.log('Orden encontrada:', orden);
                                                        if (orden) {
                                                            verOrdenCompleta(orden, e);
                                                        } else {
                                                            Swal.fire('No encontrada', 'No se pudo encontrar la orden', 'error');
                                                        }
                                                    } catch (error) {
                                                        console.error('Error al cargar orden:', error);
                                                        Swal.fire('Error', 'Error al cargar la orden', 'error');
                                                    }
                                                }
                                            }}
                                            style={{ cursor: item.tipo_item === 'orden' ? 'pointer' : 'default' }}
                                        >
                                            <td>
                                                <div style={{ fontWeight: 'bold' }}>{item.descripcion}</div>
                                                {item.tipo_item === 'orden' && <small style={{ color: '#1976d2' }}>🔍 Click para ver detalles - Orden #{item.referencia_id}</small>}
                                            </td>
                                            <td style={{ textAlign: 'center' }}>{item.cantidad}</td>
                                            <td style={{ textAlign: 'right' }}>${item.precio_unitario}</td>
                                            <td style={{ textAlign: 'right', fontWeight: 'bold' }}>${item.subtotal}</td>
                                            <td style={{ textAlign: 'center' }}>
                                                <button onClick={(e) => { e.stopPropagation(); eliminarItemDeCuenta(item.id); }} style={{ border: 'none', background: 'none', color: '#d32f2f', cursor: 'pointer' }} title="Eliminar ítem"><FaTrash /></button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* SECCIÓN 2: HISTORIAL DE PAGOS */}
                        <h4 style={{ background: '#e8f5e9', padding: '8px', borderRadius: '4px', margin: '0 0 10px 0' }}>💰 Historial de Pagos / Señas</h4>
                        <div className="table-container" style={{ maxHeight: '150px', overflowY: 'auto', marginBottom: '20px' }}>
                            <table>
                                <thead><tr><th>Fecha</th><th>Descripción</th><th>Usuario</th><th style={{ textAlign: 'right' }}>Monto</th></tr></thead>
                                <tbody>
                                    {movimientosCuenta.map(mov => (
                                        <tr key={mov.id}>
                                            <td>{formatDate(mov.fecha_hora)}</td>
                                            <td>{mov.descripcion}</td>
                                            <td>{mov.usuario_nombre || 'Sistema'}</td>
                                            <td style={{ textAlign: 'right', color: '#2e7d32', fontWeight: 'bold' }}>
                                                + ${parseFloat(mov.monto).toFixed(2)}
                                            </td>
                                        </tr>
                                    ))}
                                    {movimientosCuenta.length === 0 && <tr><td colSpan="4" style={{ textAlign: 'center', color: '#999' }}>No hay pagos registrados</td></tr>}
                                </tbody>
                            </table>
                        </div>

                        {/* FOOTER: TOTALES Y ACCIÓN DE PAGO */}
                        <div style={{ background: '#fafafa', padding: '15px', borderRadius: '8px', border: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <div style={{ fontSize: '0.9rem', color: '#666' }}>Saldo Total Pendiente:</div>
                                <div style={{ fontSize: '2rem', fontWeight: 'bold', color: parseFloat(modalDetalleCuenta.saldo_actual) > 0 ? '#d32f2f' : '#2e7d32' }}>
                                    ${parseFloat(modalDetalleCuenta.saldo_actual).toFixed(2)}
                                </div>
                            </div>

                            {parseFloat(modalDetalleCuenta.saldo_actual) > 0 && modalDetalleCuenta.estado !== 'ELIMINADO' && (
                                <button
                                    className="btn-primary"
                                    style={{ padding: '10px 20px', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}
                                    onClick={() => iniciarCobro(modalDetalleCuenta)}
                                >
                                    <FaHandHoldingUsd size={20} /> Registrar Pago / Seña
                                </button>
                            )}
                        </div>

                    </div>
                </div>
            )}

            {/* ===== MODAL VISUALIZAR ORDEN  ===== */}
            {ordenVisualizar && (
                <div className="modal-overlay" style={{ zIndex: 10000 }}>
                    <div className="modal-content" style={{ maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #eee', paddingBottom: '10px', marginBottom: '15px' }}>
                            <h2 style={{ margin: 0 }}>Orden #{ordenVisualizar.id}: {ordenVisualizar.trabajo_titulo}</h2>
                            <button onClick={() => setOrdenVisualizar(null)} className="modal-close-header">&times;</button>
                        </div>

                        <div className="row">
                            <div className="col">
                                <label className="form-label">Cliente</label>
                                <input className="form-input" value={ordenVisualizar.cliente_nombre} readOnly disabled style={{ background: '#f9f9f9' }} />
                            </div>
                            <div className="col">
                                <label className="form-label">Estado</label>
                                <div style={{ padding: '10px', background: '#eee', borderRadius: '5px', fontWeight: 'bold' }}>{ordenVisualizar.estado}</div>
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">Descripción General</label>
                            <textarea className="form-textarea" value={ordenVisualizar.descripcion || ''} readOnly disabled style={{ background: '#f9f9f9' }} />
                        </div>

                        {/* TABLA DE ÍTEMS DE LA ORDEN */}
                        <h4 style={{ borderBottom: '2px solid #eee', paddingBottom: '5px', marginTop: '20px' }}>Detalle de Trabajos / Sellos</h4>
                        <div className="table-container">
                            <table>
                                <thead><tr><th>Producto/Detalle</th><th>Descripción</th><th>Precio</th></tr></thead>
                                <tbody>
                                    {detallesOrdenVis.sellos.map(s => (
                                        <tr key={`s-${s.id}`}>
                                            <td>{s.nombre_producto}</td>
                                            <td>{s.contenido} {s.fuente ? `(${s.fuente})` : ''}</td>
                                            <td>${s.precio}</td>
                                        </tr>
                                    ))}
                                    {detallesOrdenVis.trabajos.map(t => (
                                        <tr key={`t-${t.id}`}>
                                            <td>{t.nombre_producto}</td>
                                            <td>{t.detalle}</td>
                                            <td>${t.precio}</td>
                                        </tr>
                                    ))}
                                    {detallesOrdenVis.sellos.length === 0 && detallesOrdenVis.trabajos.length === 0 && (
                                        <tr><td colSpan="3" style={{ textAlign: 'center', color: '#999' }}>Sin items detallados</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div style={{ textAlign: 'right', marginTop: '20px', fontSize: '1.2rem' }}>
                            Total Orden: <strong>${ordenVisualizar.monto_total}</strong>
                        </div>

                        <div className="modal-actions">
                            {(() => {
                                const cliente = todosLosClientes.find(c => c.id === ordenVisualizar.cliente_id);
                                const tieneWhatsApp = cliente && cliente.celular;
                                return tieneWhatsApp ? (
                                    <button
                                        className="btn-primary"
                                        style={{ background: '#25d366', marginRight: 'auto' }}
                                        onClick={() => {
                                            WhatsAppUtils.abrirChat(
                                                cliente.celular,
                                                WhatsAppUtils.mensajes.consultaOrden(ordenVisualizar.cliente_nombre, ordenVisualizar.trabajo_titulo, config)
                                            );
                                        }}
                                    >
                                        <FaWhatsapp style={{ marginRight: '5px' }} /> Abrir Chat
                                    </button>
                                ) : null;
                            })()}
                            <button className="btn-primary" onClick={() => setOrdenVisualizar(null)}>Cerrar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// COMPONENTE NUEVA VENTA
const NuevaVenta = ({ usuario }) => {
    const location = useLocation();

    const [clientes, setClientes] = useState([]);
    const [productos, setProductos] = useState([]);
    const [cajas, setCajas] = useState([]);
    const [config, setConfig] = useState({});

    const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
    const [busquedaCli, setBusquedaCli] = useState("");
    const [mostrarResultadosCli, setMostrarResultadosCli] = useState(false);

    const [carrito, setCarrito] = useState([]);
    const [condicionVenta, setCondicionVenta] = useState("Contado");
    const [metodoPago, setMetodoPago] = useState("Efectivo");
    const [cajaDestino, setCajaDestino] = useState("");

    const [manualDesc, setManualDesc] = useState("");
    const [manualPrecio, setManualPrecio] = useState("");
    const [termProducto, setTermProducto] = useState("");

    const [modalConfirmacion, setModalConfirmacion] = useState(false);
    const [datosPendientesEnvio, setDatosPendientesEnvio] = useState(null);
    const [cantidadCopias, setCantidadCopias] = useState(2);
    const [faseProceso, setFaseProceso] = useState('confirmacion');
    const [logProgreso, setLogProgreso] = useState([]);

    const [errorTitulo, setErrorTitulo] = useState("");
    const [mensajeError, setMensajeError] = useState("");
    const [resultadoFinal, setResultadoFinal] = useState(null);

    const [tasaImpuesto, setTasaImpuesto] = useState(0);
    const [descontarStock, setDescontarStock] = useState(false);
    const [forzarCopiaContado, setForzarCopiaContado] = useState(true);

    useEffect(() => {
        axios.get(`${API_URL}/clientes`).then(r => setClientes(r.data));
        axios.get(`${API_URL}/productos`).then(r => setProductos(r.data));
        axios.get(`${API_URL}/cajas/estado`).then(r => {
            const abiertas = r.data.filter(c => c.sesion_id);
            setCajas(abiertas); if (abiertas.length > 0) setCajaDestino(abiertas[0].id);
        });
        axios.get(`${API_URL}/configuracion`).then(r => {
            setConfig(r.data);
            setTasaImpuesto(parseFloat(r.data.porcentaje_impuesto_adicional) || 0);
        });
    }, []);

    const handleToggleForzarContado = () => {
        if (forzarCopiaContado) {
            alert("⚠️ Advertencia: En la factura aparecerá la condición real (ej: Cuenta Corriente).");
        }
        setForzarCopiaContado(!forzarCopiaContado);
    };

    useEffect(() => {
        if (location.state && clientes.length > 0) {
            const { clienteId, items } = location.state;
            if (clienteId) {
                const cliEncontrado = clientes.find(c => c.id === clienteId);
                if (cliEncontrado) {
                    setClienteSeleccionado(cliEncontrado);
                    setBusquedaCli(formatNombre(cliEncontrado));
                }
            }
            if (items && items.length > 0) {
                const itemsProcesados = items.map(i => ({ ...i, precioBase: i.precio }));
                setCarrito(itemsProcesados);
            }
            window.history.replaceState({}, document.title);
        }
    }, [location.state, clientes]);

    const resultadosClientes = clientes.filter(c => {
        if (busquedaCli.length < 2) return false;
        const t = busquedaCli.toLowerCase();
        return c.nombre.toLowerCase().includes(t) || (c.cuit && c.cuit.includes(t));
    });

    const seleccionarCliente = (c) => { setClienteSeleccionado(c); setBusquedaCli(formatNombre(c)); setMostrarResultadosCli(false); };

    const agregarItemManual = (e) => {
        e.preventDefault();

        if (!manualDesc || !manualPrecio) {
            return Swal.fire('Datos incompletos', 'Ingresa descripción y precio.', 'warning');
        }

        const nuevoItem = {
            id: Date.now(),
            descripcion: manualDesc,
            precio: parseFloat(manualPrecio) * (1 + tasaImpuesto / 100),
            precioBase: parseFloat(manualPrecio),
            cantidad: 1,
            modoCalculo: 'impuesto_propio',
            alicuota_iva: 21.00
        };

        setCarrito([...carrito, nuevoItem]);
        setManualDesc("");
        setManualPrecio("");
    };

    // 2. VER ORDEN  (Desde el buscador)
    const verOrdenPreliminar = (orden, e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        Swal.fire({
            title: `Orden #${orden.id}`,
            html: `
                <div style="text-align:left">
                    <p><strong>Trabajo:</strong> ${orden.trabajo_titulo}</p>
                    <p><strong>Detalle:</strong> ${orden.descripcion || '-'}</p>
                    <p><strong>Monto:</strong> $${orden.monto_total}</p>
                </div>
            `,
            confirmButtonText: 'Cerrar'
        });
    };

    // 3. ABRIR DETALLE DESDE LA LISTA 
    const verOrdenAgregada = (id) => {
        const orden = ordenes.find(o => o.id === id);
        if (orden) verOrdenPreliminar(orden, { preventDefault: () => { }, stopPropagation: () => { } });
    };


    // 4. ACTUALIZAR PRECIO/CANTIDAD EN LISTA
    const actualizarItemLista = (tipo, id, campo, valor) => {
        const val = parseFloat(valor) || 0;
        if (tipo === 'manual') {
            setItemsManual(itemsManual.map(i => i.id === id ? { ...i, [campo]: val } : i));
        } else {
            setItemsSeleccionados(itemsSeleccionados.map(i => i.id === id && i.tipo === tipo ? { ...i, [campo]: val } : i));
        }
    };

    const agregarDesdeBuscador = (p) => {
        const existe = carrito.find(item => item.id === p.id);
        if (existe) {
            setCarrito(carrito.map(item => item.id === p.id ? { ...item, cantidad: item.cantidad + 1 } : item));
        } else {
            const pBase = parseFloat(p.precio);
            const precioConImpuesto = pBase * (1 + tasaImpuesto / 100);
            setCarrito([...carrito, {
                id: p.id,
                descripcion: p.nombre,
                precio: precioConImpuesto,
                precioBase: pBase,
                cantidad: 1,
                modoCalculo: 'impuesto_propio',
                alicuota_iva: 21.00
            }]);
        }
        setTermProducto("");
    };

    const actualizarLinea = (index, campo, valor) => {
        const nuevo = [...carrito];
        if (campo === 'descripcion') nuevo[index][campo] = valor;
        else if (campo === 'cantidad') {
            const cant = parseInt(valor) || 1;
            if (cant < 1) nuevo[index][campo] = 1;
            else nuevo[index][campo] = cant;
        }
        else if (campo === 'precio') {
            const val = parseFloat(valor) || 0;
            if (val < 0) return;
            nuevo[index].precio = val;
            nuevo[index].precioBase = val;
        }
        else if (campo === 'modoCalculo') {
            nuevo[index].modoCalculo = valor;
            const base = nuevo[index].precioBase;
            const alicuota = nuevo[index].alicuota_iva || 21.00;

            if (valor === 'impuesto_propio') {
                nuevo[index].precio = base * (1 + tasaImpuesto / 100);
            } else if (valor === 'iva_real') {
                nuevo[index].precio = base * (1 + alicuota / 100);
            } else if (valor === 'manual') {
                nuevo[index].precio = base;
            }
        }
        else if (campo === 'alicuota_iva') {
            if (parseFloat(valor) === 0) {
                const confirmar = window.confirm(
                    '⚠️ ADVERTENCIA: IVA 0% (Exento)\n\n' +
                    'Solo usar para:\n' +
                    '• Exportaciones\n' +
                    '• Operaciones legalmente exentas\n' +
                    '• Material didáctico registrado\n\n' +
                    'Uso indebido puede generar inspección AFIP.\n\n' +
                    '¿Confirmas usar IVA 0%?'
                );
                if (!confirmar) return;
            }

            nuevo[index].alicuota_iva = parseFloat(valor);
            if (nuevo[index].modoCalculo === 'iva_real') {
                const base = nuevo[index].precioBase;
                nuevo[index].precio = base * (1 + parseFloat(valor) / 100);
            }
        }
        setCarrito(nuevo);
    };

    const quitarDelCarrito = (index) => { const nuevo = [...carrito]; nuevo.splice(index, 1); setCarrito(nuevo); };
    const calcularTotal = () => carrito.reduce((acc, item) => acc + (item.precio * item.cantidad), 0);


    const intentarProcesar = async (esPresupuesto) => {
        if (!clienteSeleccionado) {
            return Swal.fire({
                icon: 'warning',
                title: 'Falta Cliente',
                text: '❌ Por favor, selecciona un Cliente.',
                confirmButtonColor: '#0d47a1'
            });
        }

        if (carrito.length === 0) {
            return Swal.fire({
                icon: 'warning',
                title: 'Carrito Vacío',
                text: '❌ No hay productos para facturar.',
                confirmButtonColor: '#0d47a1'
            });
        }

        let condicionFinal = condicionVenta;
        let cajaFinal = cajaDestino;

        if (!esPresupuesto && condicionVenta === 'Contado' && !cajaDestino) {
            const result = await Swal.fire({
                title: '⚠️ NO HAY CAJA ABIERTA',
                text: "No puedes cobrar en Efectivo sin caja. ¿Deseas registrarlo como DEUDA (Cta. Cte.)?",
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#d33',
                cancelButtonColor: '#3085d6',
                confirmButtonText: 'Sí, registrar Deuda',
                cancelButtonText: 'Cancelar'
            });

            if (result.isConfirmed) {
                condicionFinal = 'Cta Cte';
                cajaFinal = null;
            } else {
                return;
            }
        }


        if (!esPresupuesto) {
            const docCliente = clienteSeleccionado.cuit || clienteSeleccionado.numero_doc || '';

            const requiereCUIT = ['1', '3'].includes(clienteSeleccionado.condicion_iva);

            if (requiereCUIT && (!docCliente || docCliente.replace(/\D/g, '').length !== 11)) {
                return Swal.fire({
                    icon: 'error',
                    title: 'Error Fiscal',
                    text: `❌ ${CONDICIONES_IVA[clienteSeleccionado.condicion_iva]} requiere CUIT válido (11 dígitos).`,
                    confirmButtonColor: '#d33'
                });
            }

            if (clienteSeleccionado.condicion_iva === '5') {
                const dniLimpio = docCliente ? docCliente.replace(/\D/g, '') : '';
                if (!dniLimpio || dniLimpio.length < 7 || dniLimpio.length > 8) {
                    return Swal.fire({
                        icon: 'error',
                        title: 'Error Fiscal',
                        text: '❌ Consumidor Final requiere DNI válido (7-8 dígitos).',
                        confirmButtonColor: '#d33'
                    });
                }
            }
        }

        setDatosPendientesEnvio({
            cliente_id: clienteSeleccionado.id,
            cliente: clienteSeleccionado,
            items: carrito,
            total: calcularTotal(),
            metodo_pago: condicionFinal === "Cta Cte" ? "Cuenta Corriente" : metodoPago,
            condicion_venta: condicionFinal,
            es_presupuesto: esPresupuesto,
            caja_id_destino: cajaFinal,
            usuario: usuario.nombre,
            usuario_rol: usuario.rol,
            descontar_stock: descontarStock,
            imprimir_contado: forzarCopiaContado
        });

        setFaseProceso('confirmacion');
        setLogProgreso([]);
        setMensajeError("");
        setErrorTitulo("");
        setModalConfirmacion(true);
    };

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    const confirmarEnvio = async () => {
        if (!datosPendientesEnvio) return;
        setFaseProceso('procesando');
        const logs = [];
        const addLog = (msg) => { logs.push(msg); setLogProgreso([...logs]); };

        try {
            addLog("🚀 Iniciando proceso...");
            addLog("🔒 Validando datos locales...");

            if (!datosPendientesEnvio.es_presupuesto) {
                addLog("🔌 Conectando con servidor AFIP...");
                addLog("📝 Solicitando autorización (CAE)...");
            } else {
                addLog("📂 Generando registro interno...");
            }

            addLog("💾 Guardando y generando PDF...");

            const payload = { ...datosPendientesEnvio, copias: cantidadCopias };
            const res = await axios.post(`${API_URL}/ventas`, payload);

            // Validar CAE en facturas (no presupuestos)
            if (!datosPendientesEnvio.es_presupuesto && !res.data?.cae) {
                throw new Error('La factura no tiene CAE. Verifica configuración AFIP.');
            }

            setResultadoFinal(res.data);
            addLog("✅ ¡Operación Exitosa!");

            setFaseProceso('exito');
            setCarrito([]);
            setClienteSeleccionado(null);
            setBusquedaCli("");
            setDescontarStock(false);

        } catch (err) {
            // Detectar errores AFIP y de conexión
            const msg = err.response?.data?.message || err.message;
            const msgLower = msg.toLowerCase();
            let titulo = "Error en la Operación";
            let detalle = msg;

            // Errores AFIP - códigos completos
            if (msg.includes('ECONNABORTED') || msg.includes('timeout')) {
                titulo = "Timeout AFIP";
                detalle = "AFIP no respondió en 30 segundos. Verifica conexión o reintenta.";
            }
            else if (msg.includes('10016')) {
                titulo = "Error de Secuencia (AFIP)";
                detalle = "El número de comprobante no coincide con el último autorizado por AFIP.";
            }
            else if (msg.includes('10015') || msg.includes('10246') || msgLower.includes('cuit') || msgLower.includes('dni')) {
                titulo = "Datos del Cliente Incorrectos";
                detalle = "El CUIT/DNI del cliente no es válido o no corresponde a su Condición frente al IVA.";
            }
            else if (msg.includes('11002') || msg.includes('11003')) {
                titulo = "Servicio AFIP no disponible";
                detalle = "AFIP está en mantenimiento o fuera de línea. Reintenta en unos minutos.";
            }
            else if (msg.includes('600') || msg.includes('601')) {
                titulo = "Error de Autenticación AFIP";
                detalle = "Token AFIP inválido o expirado. Contacta al administrador.";
            }
            else if (msg.includes('10217') || msg.includes('10234')) {
                titulo = "Error en Totales (AFIP)";
                detalle = "Los totales enviados no coinciden con los calculados por AFIP.";
            }
            else if (msgLower.includes('alícuota') || msgLower.includes('iva no soportada')) {
                titulo = "Alícuota IVA Inválida";
                detalle = "La alícuota IVA seleccionada no está soportada. Usa: 0%, 2.5%, 5%, 10.5%, 21% o 27%.";
            }
            else if (msg.includes('ECONNREFUSED') || msg.includes('500')) {
                titulo = "Fallo de Conexión / Servidor";
                detalle = "No se pudo conectar con el servidor local o AFIP no responde.";
            }
            else if (!datosPendientesEnvio.es_presupuesto && msg.includes('no tiene CAE')) {
                titulo = "CAE no recibido";
                detalle = "La factura no recibió CAE de AFIP. Verifica configuración.";
            }

            setErrorTitulo(titulo);
            setMensajeError(detalle);
            addLog("❌ ERROR");
            setFaseProceso('error');
        }
    };

    const cerrarModalCompleto = () => { setModalConfirmacion(false); setDatosPendientesEnvio(null); };
    const abrirPdf = () => { if (resultadoFinal?.ruta_pdf) window.open(`${API_URL}/docs/${resultadoFinal.ruta_pdf}`, '_blank'); };
    const abrirCarpeta = () => { if (resultadoFinal?.ruta_pdf) axios.post(`${API_URL}/abrir-ubicacion`, { ruta: resultadoFinal.ruta_pdf }); };
    const textoBotonPdf = datosPendientesEnvio?.es_presupuesto ? "VER PRESUPUESTO PDF" : "VER FACTURA PDF";

    return (
        <div>
            <div className="module-header"><h1 style={{ color: '#333' }}>Nueva Venta</h1></div>

            <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start' }}>
                <div style={{ flex: 3 }}>
                    <div style={{ background: 'white', padding: '20px', borderRadius: '8px', marginBottom: '20px', position: 'relative', border: '1px solid #e0e0e0' }}>
                        <label className="form-label" style={{ color: '#0d47a1' }}><FaSearch /> Buscar Cliente</label>
                        <input className="form-input" style={{ fontSize: '1.1rem' }} value={busquedaCli} onChange={e => { setBusquedaCli(e.target.value); setMostrarResultadosCli(true); }} placeholder="Escribe para buscar..." />
                        {mostrarResultadosCli && resultadosClientes.length > 0 && (
                            <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid #ccc', zIndex: 100, maxHeight: '200px', overflowY: 'auto', boxShadow: '0 4px 8px rgba(0,0,0,0.1)' }}>
                                {resultadosClientes.map(c => (<div key={c.id} onClick={() => seleccionarCliente(c)} style={{ padding: '10px', cursor: 'pointer', borderBottom: '1px solid #eee', background: 'white' }}><strong>{formatNombre(c)}</strong> <small style={{ color: '#666' }}>{c.cuit ? ` - CUIT: ${c.cuit}` : ''}</small></div>))}
                            </div>
                        )}
                        {clienteSeleccionado && (<div style={{ marginTop: '10px', padding: '10px', background: '#e8f5e9', color: 'green', borderRadius: '5px' }}>✅ Cliente seleccionado: <strong>{formatNombre(clienteSeleccionado)}</strong><div style={{ fontSize: '0.8rem', marginTop: '5px', color: '#2e7d32' }}>{clienteSeleccionado.cuit ? `CUIT: ${clienteSeleccionado.cuit}` : `DNI: ${clienteSeleccionado.numero_doc || 'Sin documento'}`} • {getCondicionIvaTexto(clienteSeleccionado.condicion_iva)}</div></div>)}
                    </div>

                    <div style={{ background: 'white', padding: '20px', borderRadius: '8px', border: '1px solid #e0e0e0' }}>
                        <div style={{ display: 'flex', gap: '10px', marginBottom: '15px', paddingBottom: '15px', borderBottom: '1px solid #eee' }}>
                            <input className="form-input" placeholder="Item Manual" value={manualDesc} onChange={e => setManualDesc(e.target.value)} style={{ flex: 3 }} />
                            <input className="form-input" type="number" placeholder="$ Precio" value={manualPrecio} onChange={e => setManualPrecio(e.target.value)} style={{ flex: 1 }} />
                            <button className="btn-primary" onClick={agregarItemManual} style={{ padding: '0 20px' }}><FaPlus /></button>
                        </div>
                        <div style={{ position: 'relative' }}>
                            <input className="form-input" placeholder="🔍 Buscar producto en stock..." value={termProducto} onChange={e => setTermProducto(e.target.value)} />
                            {termProducto.length > 1 && (<div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid #ccc', zIndex: 90, maxHeight: '150px', overflowY: 'auto', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>{productos.filter(p => p.nombre.toLowerCase().includes(termProducto.toLowerCase())).map(p => (<div key={p.id} onClick={() => agregarDesdeBuscador(p)} style={{ padding: '8px', cursor: 'pointer', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between' }}><span>{p.nombre}</span> <strong>${p.precio}</strong></div>))}</div>)}
                        </div>
                        <table style={{ width: '100%', marginTop: '20px', borderCollapse: 'collapse' }}>
                            <thead><tr style={{ background: '#f9f9f9', borderBottom: '2px solid #ddd' }}><th style={{ padding: '10px', textAlign: 'left' }}>Cant</th><th style={{ padding: '10px', textAlign: 'left' }}>Descripción</th><th style={{ padding: '10px', textAlign: 'center' }}>Modo Cálculo</th><th style={{ padding: '10px', textAlign: 'center' }}>IVA (Factura)</th><th style={{ padding: '10px', textAlign: 'right' }}>Precio</th><th style={{ padding: '10px', textAlign: 'right' }}>Subtotal</th><th></th></tr></thead>
                            <tbody>{carrito.map((item, index) => {
                                const modo = item.modoCalculo || 'impuesto_propio';
                                const esIvaReal = modo === 'iva_real';
                                const esFigurativo = !esIvaReal;

                                return (<tr key={index} style={{ borderBottom: '1px solid #eee' }}>
                                    <td style={{ padding: '10px' }}><input type="number" className="form-input" style={{ width: '60px' }} value={item.cantidad} onChange={(e) => actualizarLinea(index, 'cantidad', e.target.value)} /></td>
                                    <td style={{ padding: '10px' }}><input type="text" className="form-input" value={item.descripcion} onChange={(e) => actualizarLinea(index, 'descripcion', e.target.value)} /></td>
                                    <td style={{ padding: '10px' }}>
                                        <select className="form-input" style={{ fontSize: '0.8rem' }} value={modo} onChange={(e) => actualizarLinea(index, 'modoCalculo', e.target.value)}>
                                            <option value="impuesto_propio">Porc. Propio ({tasaImpuesto}%)</option>
                                            <option value="iva_real">IVA Real</option>
                                            <option value="manual">Manual</option>
                                        </select>
                                    </td>
                                    <td style={{ padding: '10px' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                            <select
                                                className="form-input"
                                                style={{
                                                    fontSize: '0.8rem',
                                                    width: '90px',
                                                    background: esIvaReal ? '#e3f2fd' : '#fff3e0',
                                                    border: esIvaReal ? '2px solid #1976d2' : '1px solid #ff9800',
                                                    fontWeight: esIvaReal ? 'bold' : 'normal'
                                                }}
                                                value={item.alicuota_iva ?? 21}
                                                onChange={(e) => actualizarLinea(index, 'alicuota_iva', e.target.value)}
                                                title={esIvaReal ? '💰 AFECTA PRECIO y factura' : '📄 Solo para factura (figurativo)'}
                                            >
                                                <option value="0">0% (Exento)</option>
                                                <option value="2.5">2.5%</option>
                                                <option value="5">5%</option>
                                                <option value="10.5">10.5%</option>
                                                <option value="21">21%</option>
                                                <option value="27">27%</option>
                                            </select>
                                            <span style={{
                                                fontSize: '0.65rem',
                                                padding: '2px 6px',
                                                borderRadius: '3px',
                                                background: esIvaReal ? '#1976d2' : '#ff9800',
                                                color: 'white',
                                                fontWeight: 'bold'
                                            }}>
                                                {esIvaReal ? 'REAL' : 'FIGURATIVO'}
                                            </span>
                                        </div>
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}><input type="number" className="form-input" style={{ width: '90px', textAlign: 'right' }} value={item.precio} onChange={(e) => actualizarLinea(index, 'precio', e.target.value)} /></td>
                                    <td style={{ padding: '10px', textAlign: 'right', fontWeight: 'bold' }}>${(item.precio * item.cantidad).toFixed(2)}</td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}><button onClick={() => quitarDelCarrito(index)} style={{ background: 'none', border: 'none', color: '#d32f2f', cursor: 'pointer' }}><FaTrash /></button></td>
                                </tr>);
                            })}</tbody>
                        </table>
                    </div>
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div style={{ background: '#263238', color: 'white', padding: '25px', borderRadius: '10px', textAlign: 'right', boxShadow: '0 4px 6px rgba(0,0,0,0.2)' }}>
                        <h3 style={{ margin: 0, opacity: 0.8, fontSize: '1rem', color: '#cfd8dc' }}>TOTAL A PAGAR</h3>
                        <h1 style={{ margin: 0, fontSize: '3.5rem', lineHeight: '1.1', color: 'white' }}>${calcularTotal().toFixed(2)}</h1>
                    </div>

                    {/* --- SWITCHES DE CONFIGURACIÓN --- */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>

                        {/* FORZAR CONTADO EN PDF */}
                        <div style={{ background: forzarCopiaContado ? '#e0f7fa' : '#ffebee', padding: '15px', borderRadius: '8px', border: forzarCopiaContado ? '1px solid #4dd0e1' : '1px solid #ef9a9a', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ color: forzarCopiaContado ? '#006064' : '#c62828', fontWeight: 'bold', fontSize: '0.9rem' }}>{forzarCopiaContado ? 'PDF: Forzar Condición "Contado"' : 'PDF: Condición Real'}</span>
                            <div className={`toggle-container`} onClick={handleToggleForzarContado}>
                                <div className={`toggle-switch ${forzarCopiaContado ? 'active' : ''}`} style={{ backgroundColor: forzarCopiaContado ? '#00acc1' : '#ccc' }}><div className="toggle-circle"></div></div>
                            </div>
                        </div>

                        {/* STOCK */}
                        <div style={{ background: descontarStock ? '#e8f5e9' : '#f5f5f5', padding: '15px', borderRadius: '8px', border: descontarStock ? '1px solid #a5d6a7' : '1px solid #ccc', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ color: descontarStock ? '#2e7d32' : '#757575', fontWeight: 'bold', fontSize: '0.9rem' }}>{descontarStock ? 'Descontar Stock' : 'NO Descontar Stock'}</span>
                            <div className={`toggle-container`} onClick={() => setDescontarStock(!descontarStock)}>
                                <div className={`toggle-switch ${descontarStock ? 'active' : ''}`} style={{ backgroundColor: descontarStock ? '#2e7d32' : '#ccc' }}><div className="toggle-circle"></div></div>
                            </div>
                        </div>

                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                        <button onClick={() => setCondicionVenta('Contado')} style={{ flex: 1, padding: '15px', border: '2px solid #2e7d32', borderRadius: '8px', background: condicionVenta === 'Contado' ? '#2e7d32' : 'white', color: condicionVenta === 'Contado' ? 'white' : '#2e7d32', fontWeight: 'bold', cursor: 'pointer' }}>CONTADO</button>
                        <button onClick={() => setCondicionVenta('Cta Cte')} style={{ flex: 1, padding: '15px', border: '2px solid #c62828', borderRadius: '8px', background: condicionVenta === 'Cta Cte' ? '#c62828' : 'white', color: condicionVenta === 'Cta Cte' ? 'white' : '#c62828', fontWeight: 'bold', cursor: 'pointer' }}>CTA. CTE.</button>
                    </div>
                    {condicionVenta === 'Contado' ? (<div style={{ background: 'white', padding: '20px', borderRadius: '8px', border: '1px solid #ddd' }}><label className="form-label">Caja Destino</label>{cajas.length > 0 ? (<select className="form-input" value={cajaDestino} onChange={e => setCajaDestino(e.target.value)}>{cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>) : <div style={{ color: '#d32f2f', fontWeight: 'bold' }}>⚠️ Abre una caja primero</div>}<label className="form-label" style={{ marginTop: '15px' }}>Medio de Pago</label><select className="form-input" value={metodoPago} onChange={e => setMetodoPago(e.target.value)}><option>Efectivo</option><option>Debito/NFC</option><option>Transferencia/QR</option><option>Credito</option><option>Cheque</option></select></div>) : (<div style={{ background: '#ffebee', padding: '20px', borderRadius: '8px', color: '#c62828', textAlign: 'center', border: '1px solid #ef9a9a' }}><strong>CUENTA CORRIENTE</strong><br /><small>Se generará deuda al cliente.</small></div>)}
                    <button
                        className="btn-primary"
                        style={{
                            padding: '20px',
                            fontSize: '1.3rem',
                            justifyContent: 'center',
                            marginTop: 'auto',
                            opacity: usuario.rol !== 'administrador' ? 0.5 : 1,
                            cursor: usuario.rol !== 'administrador' ? 'not-allowed' : 'pointer',
                            position: 'relative'
                        }}
                        onClick={() => usuario.rol === 'administrador' ? intentarProcesar(false) : null}
                        disabled={usuario.rol !== 'administrador'}
                        title={usuario.rol !== 'administrador' ? '🔒 Solo administradores pueden facturar' : 'Emitir factura AFIP'}
                    >
                        {usuario.rol !== 'administrador' && '🔒 '}
                        EMITIR FACTURA
                    </button>
                    <button className="btn-primary" style={{ padding: '15px', justifyContent: 'center', background: '#00897b' }} onClick={() => intentarProcesar(true)}>GUARDAR PRESUPUESTO</button>
                </div>
            </div>

            {/* MODAL CONFIRMACIÓN */}
            {modalConfirmacion && datosPendientesEnvio && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '500px', padding: '0', overflow: 'hidden', borderTop: 'none', borderRadius: '10px', boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }}>
                        {faseProceso === 'confirmacion' && (
                            <div>
                                <div style={{ padding: '20px', background: '#0d47a1', color: 'white', textAlign: 'center' }}><h2 style={{ margin: 0 }}>Confirmar Operación</h2></div>
                                <div style={{ padding: '30px' }}>
                                    <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                                        <h1 style={{ color: '#2e7d32', fontSize: '2.8rem', margin: 0 }}>${datosPendientesEnvio.total.toFixed(2)}</h1>
                                        <p style={{ color: '#666', margin: 0 }}>{datosPendientesEnvio.items.length} ítems • {datosPendientesEnvio.condicion_venta}</p>
                                        {datosPendientesEnvio.imprimir_contado && datosPendientesEnvio.condicion_venta !== 'Contado' && <p style={{ color: '#006064', fontWeight: 'bold', marginTop: '5px', fontSize: '0.9rem' }}>📄 PDF saldrá como "Contado"</p>}
                                    </div>
                                    <div style={{ background: '#f5f5f5', padding: '15px', borderRadius: '8px', marginBottom: '20px' }}>
                                        <strong>Cliente:</strong> {formatNombre(clienteSeleccionado)}
                                    </div>
                                    <div style={{ marginBottom: '25px', textAlign: 'center' }}>
                                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.9rem', color: '#555', fontWeight: 'bold' }}>🖨️ Copias impresas del PDF:</label>
                                        <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                                            {[1, 2, 3].map(n => (<button key={n} onClick={() => setCantidadCopias(n)} style={{ padding: '10px 20px', border: '1px solid #0d47a1', borderRadius: '5px', background: cantidadCopias === n ? '#0d47a1' : 'white', color: cantidadCopias === n ? 'white' : '#0d47a1', cursor: 'pointer', fontWeight: 'bold' }}>{n === 1 ? 'Original' : n === 2 ? 'Orig+Dup' : 'Trip.'}</button>))}
                                        </div>
                                    </div>
                                    <div className="modal-actions" style={{ justifyContent: 'center' }}>
                                        <button className="btn-cancel" onClick={cerrarModalCompleto} style={{ padding: '12px 25px' }}>Cancelar</button>
                                        <button className="btn-primary" onClick={confirmarEnvio} style={{ padding: '12px 40px', fontSize: '1.1rem' }}>CONFIRMAR</button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {faseProceso === 'procesando' && (
                            <div>
                                <div style={{ padding: '20px', background: 'white', color: '#333', textAlign: 'center', borderBottom: '1px solid #eee' }}><h2 style={{ margin: 0, color: '#0d47a1' }}>Procesando...</h2></div>
                                <div style={{ padding: '30px', minHeight: '250px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                    <div style={{ width: '100%', maxWidth: '350px' }}>
                                        {logProgreso.map((l, i) => (
                                            <div key={i} style={{ marginBottom: '10px', fontSize: '1rem', color: '#555', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                {l.includes('✅') ? <FaCheckCircle color="green" /> : <div className="loading-spinner-small"></div>}
                                                {l}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                        {faseProceso === 'exito' && (
                            <div>
                                <div style={{ padding: '30px 20px', background: '#0d47a1', textAlign: 'center' }}>
                                    <FaCheckCircle size={70} style={{ marginBottom: '10px', color: 'white' }} />
                                    <h1 style={{ margin: 0, fontSize: '2rem', color: 'white' }}>¡Listo!</h1>
                                </div>
                                <div style={{ padding: '30px', textAlign: 'center' }}>
                                    <p style={{ fontSize: '1.1rem', marginBottom: '25px', color: '#333' }}>
                                        Comprobante <strong>#{resultadoFinal?.nro?.toString().padStart(8, '0')}</strong> generado.
                                    </p>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                        {(() => {
                                            const cliente = datosPendientesEnvio?.cliente;
                                            const tieneWhatsApp = cliente && cliente.celular;
                                            const esPresupuesto = datosPendientesEnvio?.es_presupuesto;

                                            return tieneWhatsApp ? (
                                                <button
                                                    onClick={() => {
                                                        // CORRECCIÓN: Usamos .total (el dato local) porque .subtotal no existe y el server no devuelve el monto
                                                        const montoFinal = datosPendientesEnvio?.total || 0;

                                                        const mensaje = esPresupuesto
                                                            ? WhatsAppUtils.mensajes.presupuestoEnviado(
                                                                cliente.razon_social || cliente.nombre,
                                                                resultadoFinal?.nro?.toString().padStart(8, '0'),
                                                                montoFinal, // <--- Aquí estaba el error
                                                                config,
                                                                resultadoFinal?.drive_link,
                                                                new Date().toLocaleDateString('es-AR')
                                                            )
                                                            : WhatsAppUtils.mensajes.facturaEnviada(
                                                                cliente.razon_social || cliente.nombre,
                                                                resultadoFinal?.nro?.toString().padStart(8, '0'),
                                                                montoFinal, // <--- Aquí estaba el error
                                                                config,
                                                                resultadoFinal?.drive_link,
                                                                new Date().toLocaleDateString('es-AR')
                                                            );
                                                        WhatsAppUtils.abrirChat(cliente.celular, mensaje);
                                                    }}
                                                    className="btn-primary"
                                                    style={{ padding: '15px', fontSize: '1.1rem', background: '#25d366', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px' }}
                                                >
                                                    <FaWhatsapp size={20} /> Enviar por WhatsApp
                                                </button>
                                            ) : null;
                                        })()}
                                        <button onClick={abrirPdf} className="btn-primary" style={{ padding: '15px', fontSize: '1.1rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px' }}>
                                            <FaFilePdf size={20} /> {textoBotonPdf}
                                        </button>
                                        <button onClick={abrirCarpeta} className="btn-light" style={{ padding: '15px', border: '2px solid #ddd', borderRadius: '6px', background: 'white', color: '#555', cursor: 'pointer', fontWeight: 'bold', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px' }}>
                                            <FaFolderOpen size={20} /> Abrir Carpeta
                                        </button>
                                        <button onClick={cerrarModalCompleto} className="btn-light" style={{ marginTop: '15px', border: '1px solid #ccc', background: '#f5f5f5', color: '#333', padding: '10px', borderRadius: '6px', cursor: 'pointer' }}>
                                            Cerrar
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {faseProceso === 'error' && (
                            <div>
                                <div style={{ padding: '20px', background: '#c62828', color: 'white', textAlign: 'center' }}><h2 style={{ margin: 0 }}>Error</h2></div>
                                <div style={{ padding: '30px', textAlign: 'center' }}>
                                    <FaExclamationTriangle size={60} color="#c62828" style={{ marginBottom: '20px' }} />
                                    <div style={{ background: '#ffebee', color: '#b71c1c', padding: '15px', borderRadius: '8px', textAlign: 'left', marginBottom: '25px', border: '1px solid #ef9a9a' }}>
                                        <h3 style={{ marginTop: 0, marginBottom: '8px', color: '#c62828' }}>{errorTitulo}</h3>
                                        <div style={{ fontSize: '0.9rem', lineHeight: '1.4' }}>
                                            <strong>Detalle técnico:</strong><br />
                                            {mensajeError}
                                        </div>
                                    </div>
                                    <button
                                        className="btn-cancel"
                                        onClick={() => {
                                            setFaseProceso('confirmacion');
                                        }}
                                        style={{ padding: '12px 30px' }}
                                    >
                                        Volver e Intentar
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

// ==========================================
//          COMPONENTE CLIENTES 
// ==========================================
const Clientes = ({ usuario }) => {
    const [listaClientes, setListaClientes] = useState([]);
    const [busqueda, setBusqueda] = useState("");
    const [modalAbierto, setModalAbierto] = useState(false);

    const [form, setForm] = useState({
        id: null, nombre: '', tipo_doc: 'DNI', numero_doc: '',
        condicion_iva: '5',
        email: '', celular: '', direccion: '', localidad: '', provincia: '', cp: ''
    });

    useEffect(() => { cargarClientes(); }, []);
    const cargarClientes = () => { axios.get(`${API_URL}/clientes`).then(res => setListaClientes(res.data)); };


    const handleIvaChange = (e) => {
        const valor = e.target.value;
        let nuevoTipoDoc = 'DNI';
        let nuevoDoc = ''; //

        if (['1', '3', '4', '6', '9', '13'].includes(valor)) {
            nuevoTipoDoc = 'CUIT';
        }

        setForm({ ...form, condicion_iva: valor, tipo_doc: nuevoTipoDoc, numero_doc: nuevoDoc });
    };

    const guardarCliente = (e) => {
        e.preventDefault();

        if (!form.nombre) return Swal.fire('Falta Nombre', 'El nombre es obligatorio', 'warning');

        const numeroLimpio = form.numero_doc ? form.numero_doc.replace(/\D/g, '') : '';
        const requiereCUIT = ['1', '3', '4', '6', '9', '13'].includes(form.condicion_iva);

        if (requiereCUIT) {
            if (!numeroLimpio) {
                return Swal.fire('Error', `${CONDICIONES_IVA[form.condicion_iva]} requiere CUIT obligatorio`, 'warning');
            }
            if (numeroLimpio.length !== 11) {
                return Swal.fire('Error Formato', 'El CUIT debe tener 11 números', 'warning');
            }
        } else if (form.condicion_iva === '5') {
            if (numeroLimpio && (numeroLimpio.length < 7 || numeroLimpio.length > 8)) {
                return Swal.fire('Error Formato', 'DNI debe tener 7-8 números', 'warning');
            }
        }

        const url = form.id ? `${API_URL}/clientes/${form.id}` : `${API_URL}/clientes`;
        const method = form.id ? 'put' : 'post';

        const data = { ...form, usuario: usuario.nombre };

        if (form.id) {
            data.cuit = numeroLimpio;
            delete data.numero_doc;
            delete data.id;
        } else {
            data.cuit = numeroLimpio;
        }

        axios[method](url, data).then(() => {
            cargarClientes();
            setModalAbierto(false);
            Swal.fire({
                icon: 'success',
                title: form.id ? 'Cliente Actualizado' : 'Cliente Registrado',
                showConfirmButton: false,
                timer: 1500
            });
        }).catch(err => {
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: err.response?.data?.error || err.message
            });
        });
    };

    const borrarCliente = async (id) => {
        const result = await Swal.fire({
            title: '¿Borrar Cliente?',
            text: "Esta acción no se puede deshacer",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Sí, borrar',
            cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
            axios.delete(`${API_URL}/clientes/${id}`).then(() => {
                cargarClientes();
                Swal.fire('Eliminado', 'El cliente ha sido eliminado.', 'success');
            });
        }
    };



    const abrirModal = (c = null) => {
        if (c) {
            setForm({
                ...c,
                numero_doc: c.cuit || '',
                condicion_iva: String(c.condicion_iva || '5'),
                direccion: c.direccion || '', localidad: c.localidad || '',
                provincia: c.provincia || '', cp: c.cp || '',
                email: c.email || '', celular: c.celular || ''
            });
        } else {
            setForm({
                id: null, nombre: '', tipo_doc: 'DNI', numero_doc: '',
                condicion_iva: '5', email: '', celular: '',
                direccion: '', localidad: '', provincia: '', cp: ''
            });
        }
        setModalAbierto(true);
    };

    const clientesFiltrados = listaClientes.filter(c => c.nombre.toLowerCase().includes(busqueda.toLowerCase()) || (c.cuit && c.cuit.includes(busqueda)));
    const esEmpresa = form.condicion_iva !== '5';

    return (
        <div>
            <div className="module-header"><h1>Gestión de Clientes</h1><button className="btn-primary" onClick={() => abrirModal(null)}><FaPlus /> Nuevo Cliente</button></div>
            <div style={{ marginBottom: '20px', background: 'white', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', display: 'flex', alignItems: 'center' }}><FaSearch style={{ color: '#aaa', margin: '10px' }} /><input type="text" placeholder="Buscar por Nombre o CUIT..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} style={{ border: 'none', width: '100%', outline: 'none' }} /></div>

            <div className="table-container">
                <table><thead><tr><th>Razón Social</th><th>Identificación</th><th>Ubicación</th><th>Teléfono</th><th>Acciones</th></tr></thead><tbody>
                    {clientesFiltrados.map((c) => (
                        <tr key={c.id}>
                            <td style={{ fontWeight: 'bold' }}>{formatNombre(c)}</td>
                            <td><span style={{ fontSize: '0.8rem', color: '#666', marginRight: '5px' }}>{c.tipo_doc}:</span>{c.cuit || '-'}</td>
                            <td>{c.localidad ? `${c.localidad}, ${c.provincia}` : '-'}</td>
                            <td>{c.celular}</td>
                            <td style={{ textAlign: 'center' }}><button className="action-btn" style={{ color: '#f57c00' }} onClick={() => abrirModal(c)}><FaEdit /></button><button className="action-btn" style={{ color: '#d32f2f' }} onClick={() => borrarCliente(c.id)}><FaTrash /></button></td>
                        </tr>
                    ))}
                </tbody></table>
            </div>

            {modalAbierto && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '700px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #eee', paddingBottom: '10px', marginBottom: '15px' }}>
                            <div><h2 style={{ margin: 0, color: '#333' }}>{form.id ? 'Editar' : 'Nuevo'} Cliente</h2></div>
                            <button onClick={() => setModalAbierto(false)} className="modal-close-header">&times;</button>
                        </div>
                        <form onSubmit={guardarCliente}>
                            <h6 style={{ borderBottom: '1px solid #eee', paddingBottom: '5px', color: '#0d47a1', marginTop: '0', display: 'flex', alignItems: 'center', gap: '5px' }}><FaFileInvoiceDollar /> Datos Fiscales</h6>
                            <div className="row">
                                <div className="col form-group" style={{ flex: 1 }}>
                                    <label className="form-label">Condición IVA *</label>
                                    <select className="form-input" value={form.condicion_iva} onChange={handleIvaChange}>
                                        <option value="5">Consumidor Final</option>
                                        <option value="1">Responsable Inscripto</option>
                                        <option value="4">Monotributo</option>
                                        <option value="3">Exento</option>
                                        <option value="6">Responsable No Inscripto</option>
                                        <option value="9">Monotributista Social</option>
                                        <option value="10">IVA No Alcanzado</option>
                                        <option value="13">Proveedor del Exterior</option>
                                    </select>
                                </div>
                                <div className="col form-group" style={{ flex: 0.5 }}>
                                    <label className="form-label">Tipo</label>
                                    <select className="form-input" value={form.tipo_doc} onChange={(e) => setForm({ ...form, tipo_doc: e.target.value })} disabled={esEmpresa} style={esEmpresa ? { backgroundColor: '#e9ecef', color: '#666' } : {}}>
                                        <option value="DNI">DNI</option>
                                        <option value="CUIT">CUIT</option>
                                    </select>
                                </div>
                                <div className="col form-group" style={{ flex: 1 }}>
                                    <label className="form-label">Número {esEmpresa && '*'}</label>
                                    <input type="text" className="form-input" placeholder="Solo números" value={form.numero_doc} onChange={(e) => setForm({ ...form, numero_doc: e.target.value })} />
                                </div>
                            </div>
                            <div className="form-group"><label className="form-label">Nombre / Razón Social *</label><input type="text" className="form-input" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></div>
                            <h6 style={{ borderBottom: '1px solid #eee', paddingBottom: '5px', color: '#0d47a1', marginTop: '15px', display: 'flex', alignItems: 'center', gap: '5px' }}><FaUsers /> Contacto y Ubicación</h6>
                            <div className="row">
                                <div className="col form-group"><label className="form-label">Email</label><input type="email" className="form-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
                                <div className="col form-group"><label className="form-label">Teléfono / Celular</label><input type="text" className="form-input" value={form.celular} onChange={(e) => setForm({ ...form, celular: e.target.value })} /></div>
                            </div>
                            <div className="row">
                                <div className="col form-group" style={{ flex: 2 }}><label className="form-label">Domicilio</label><input type="text" className="form-input" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} placeholder="Ej: San Martín 1234" /></div>
                                <div className="col form-group" style={{ flex: 1 }}><label className="form-label">C.P.</label><input type="text" className="form-input" value={form.cp} onChange={(e) => setForm({ ...form, cp: e.target.value })} /></div>
                            </div>
                            <div className="row">
                                <div className="col form-group"><label className="form-label">Provincia</label><input type="text" className="form-input" value={form.provincia} onChange={(e) => setForm({ ...form, provincia: e.target.value })} placeholder="Ej: Entre Ríos" /></div>
                                <div className="col form-group"><label className="form-label">Localidad</label><input type="text" className="form-input" value={form.localidad} onChange={(e) => setForm({ ...form, localidad: e.target.value })} placeholder="Ej: Concepción" /></div>
                            </div>
                            <div className="modal-actions"><button type="button" className="btn-cancel" onClick={() => setModalAbierto(false)}>Cancelar</button><button type="submit" className="btn-primary">Guardar</button></div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
// ==========================================
//         COMPONENTE DASHBOARD (INICIO-HOME)
// ==========================================
const Home = () => {
    const [seccion, setSeccion] = useState('tablero');
    const [activeTab, setActiveTab] = useState('Grafica');

    const [ordenes, setOrdenes] = useState([]);
    const [productos, setProductos] = useState([]);
    const [config, setConfig] = useState({});

    const [filtroStock, setFiltroStock] = useState('Todos');
    const [filtroUrgencia, setFiltroUrgencia] = useState('Todos');
    const [filtroEstado, setFiltroEstado] = useState('Todos');

    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => { cargarDatos(); }, [location]);




    const cargarDatos = () => {
        axios.get(`${API_URL}/ordenes`)
            .then(res => setOrdenes(res.data))
            .catch(err => console.error("Error órdenes:", err));

        axios.get(`${API_URL}/productos`)
            .then(res => setProductos(res.data))
            .catch(err => console.error("Error productos:", err));

        axios.get(`${API_URL}/configuracion`)
            .then(res => setConfig(res.data))
            .catch(err => console.error("Error configuración:", err));
    };

    const irAEditarProducto = (producto) => { navigate('/productos', { state: { productoEditar: producto } }); };

    const ignorarAlerta = (producto, e) => {
        e.stopPropagation();
        if (window.confirm(`¿Dejar de alertar sobre "${producto.nombre}"?\n\nEsto establecerá su Stock Mínimo en 0.`)) {
            axios.put(`${API_URL}/productos/${producto.id}`, { ...producto, stock_minimo: 0 }).then(cargarDatos);
        }
    };

    const stockBajo = productos.filter(p => {
        if (p.categoria === 'Gráfica') return false;
        const esBajo = p.stock_actual <= p.stock_minimo;
        if (!esBajo) return false;
        if (filtroStock === 'Todos') return true;
        return p.categoria === filtroStock;
    });

    const cambiarEstado = (id, est) => { axios.put(`${API_URL}/ordenes/${id}/estado`, { estado: est, usuario_estado: 'Sistema' }).then(cargarDatos); };

    const ordenesFiltradasTipo = ordenes.filter(o => {
        if (['Entregado', 'Anulado', 'Terminado'].includes(o.estado)) return false;

        if (activeTab === 'Sello') return o.tipo_orden === 'Sello';
        return o.tipo_orden !== 'Sello';
    });

    const getEstadoSemana = (fecha) => {
        if (!fecha) return { color: '#ccc', bg: '#f5f5f5', texto: '-' };
        const diff = new Date(fecha) - new Date();
        const dias = Math.ceil(diff / (1000 * 60 * 60 * 24));
        const PRE = parseInt(config.dias_alerta_precaucion) || 3;
        const URG = parseInt(config.dias_alerta_urgente) || 5;

        if (dias <= 2) return { color: '#d32f2f', bg: '#ffebee', texto: 'CRÍTICO' };
        if (dias <= URG && dias > PRE) return { color: '#ef6c00', bg: '#fff3e0', texto: 'URGENTE' };
        if (dias <= PRE) return { color: '#fbc02d', bg: '#fffde7', texto: 'PRECAUCIÓN' };
        return { color: '#388e3c', bg: '#e8f5e9', texto: 'A TIEMPO' };
    };

    const listaVisible = ordenesFiltradasTipo.filter(o => {
        if (filtroUrgencia !== 'Todos') {
            if (getEstadoSemana(o.fecha_entrega).texto !== filtroUrgencia.toUpperCase()) return false;
        }
        if (filtroEstado !== 'Todos' && o.estado !== filtroEstado) return false;
        return true;
    }).sort((a, b) => new Date(a.fecha_entrega) - new Date(b.fecha_entrega));

    const getBgColor = (est) => { switch (est) { case 'Pendiente': return '#e53935'; case 'En Proceso': return '#fb8c00'; default: return '#757575'; } };
    const irAEditarOrden = (orden) => { navigate('/ordenes', { state: { ordenParaEditar: orden } }); };
    const toggleFiltroEstado = (estado) => { setFiltroEstado(filtroEstado === estado ? 'Todos' : estado); };

    return (
        <div>
            {/* CABECERA PRINCIPAL */}
            <div className="module-header" style={{ alignItems: 'center' }}>
                <h1 style={{ margin: 0 }}>Inicio</h1>

                <div style={{ display: 'flex', background: '#f0f2f5', padding: '5px', borderRadius: '12px', border: '1px solid #ddd' }}>
                    <button
                        onClick={() => setSeccion('tablero')}
                        style={{
                            padding: '10px 25px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 'bold', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px',
                            background: seccion === 'tablero' ? 'white' : 'transparent',
                            color: seccion === 'tablero' ? '#0d47a1' : '#777',
                            boxShadow: seccion === 'tablero' ? '0 2px 5px rgba(0,0,0,0.1)' : 'none',
                            transition: 'all 0.2s'
                        }}
                    >
                        <FaClipboardList /> Tablero
                    </button>
                    <button
                        onClick={() => setSeccion('stock')}
                        style={{
                            padding: '10px 25px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 'bold', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px',
                            background: seccion === 'stock' ? 'white' : 'transparent',
                            color: seccion === 'stock' ? '#e65100' : '#777',
                            boxShadow: seccion === 'stock' ? '0 2px 5px rgba(0,0,0,0.1)' : 'none',
                            transition: 'all 0.2s'
                        }}
                    >
                        <FaExclamationTriangle /> Alertas {stockBajo.length > 0 && <span style={{ background: '#d32f2f', color: 'white', borderRadius: '10px', padding: '2px 6px', fontSize: '0.75rem', marginLeft: '5px' }}>{stockBajo.length}</span>}
                    </button>
                </div>
            </div>

            {/* --- VISTA 1: TABLERO DE CONTROL --- */}
            {seccion === 'tablero' && (
                <div className="dashboard-fade-in">
                    <div className="tabs-container" style={{ marginBottom: 0, borderBottom: 'none' }}>
                        <button className={`tab-button ${activeTab === 'Grafica' ? 'active' : ''}`} onClick={() => setActiveTab('Grafica')}><FaPenNib /> Gráfica</button>
                        <button className={`tab-button ${activeTab === 'Sello' ? 'active' : ''}`} onClick={() => setActiveTab('Sello')}><FaStamp /> Sellos</button>
                    </div>

                    {/* KPI INDICADORES */}
                    <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', marginTop: '15px', flexWrap: 'wrap' }}>
                        {['CRÍTICO', 'URGENTE', 'A TIEMPO', 'TODOS'].map(kpi => (
                            <div key={kpi} onClick={() => setFiltroUrgencia(kpi === 'TODOS' ? 'Todos' : kpi)}
                                style={{ flex: 1, minWidth: '120px', padding: '15px', borderRadius: '8px', cursor: 'pointer', textAlign: 'center', color: 'white', background: kpi === 'CRÍTICO' ? '#d32f2f' : kpi === 'URGENTE' ? '#ef6c00' : kpi === 'A TIEMPO' ? '#388e3c' : '#0d47a1', opacity: (filtroUrgencia.toUpperCase() === kpi || filtroUrgencia === 'Todos') ? 1 : 0.4, transition: '0.2s' }}>
                                <div style={{ fontWeight: 'bold', fontSize: '0.85rem' }}>{kpi}</div>
                                <div style={{ fontSize: '1.8rem', fontWeight: 'bold' }}>{kpi === 'TODOS' ? ordenesFiltradasTipo.length : ordenesFiltradasTipo.filter(o => getEstadoSemana(o.fecha_entrega).texto === kpi).length}</div>
                            </div>
                        ))}
                    </div>

                    <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
                        <button className={`status-filter-btn ${filtroEstado === 'Pendiente' ? 'active' : ''}`} onClick={() => toggleFiltroEstado('Pendiente')} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#e53935' }}></div> Pendientes</button>
                        <button className={`status-filter-btn ${filtroEstado === 'En Proceso' ? 'active' : ''}`} onClick={() => toggleFiltroEstado('En Proceso')} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#fb8c00' }}></div> En Proceso</button>
                    </div>

                    {/* TABLA SCROLLABLE MEJORADA */}
                    <div className="table-container">
                        <div className="table-scroll-container" style={{ maxHeight: '70vh' }}>
                            <table>
                                <thead className="sticky-header">
                                    <tr><th>Prioridad</th><th>Cliente</th><th>{activeTab === 'Sello' ? 'Modelo / Detalle' : 'Trabajo'}</th><th>Entrega</th><th>Estado</th><th>Usuario</th></tr>
                                </thead>
                                <tbody>
                                    {listaVisible.map(o => {
                                        const sem = getEstadoSemana(o.fecha_entrega);
                                        return (
                                            <tr key={o.id} onClick={() => irAEditarOrden(o)} style={{ cursor: 'pointer' }}>
                                                <td><span style={{ background: sem.bg, color: sem.color, padding: '4px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}>{sem.texto}</span></td>
                                                <td style={{ fontWeight: 'bold' }}>{o.cliente_nombre}</td>
                                                <td>{o.trabajo_titulo}</td>
                                                <td>{formatDate(o.fecha_entrega)}</td>
                                                <td onClick={e => e.stopPropagation()}><select className="status-select" value={o.estado} onChange={e => cambiarEstado(o.id, e.target.value)} style={{ backgroundColor: getBgColor(o.estado) }}><option>Pendiente</option><option>En Proceso</option><option>Terminado</option><option>Entregado</option></select></td>
                                                <td style={{ fontSize: '0.8rem', color: '#666' }}>{o.usuario}</td>
                                            </tr>
                                        );
                                    })}
                                    {listaVisible.length === 0 && <tr><td colSpan="6" style={{ textAlign: 'center', padding: '30px', color: '#999', fontSize: '1.1rem' }}>¡Todo al día! No hay órdenes pendientes.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* --- VISTA 2: ALERTAS DE STOCK --- */}
            {seccion === 'stock' && (
                <div className="stock-warning-container" style={{ marginTop: 0, borderTop: '5px solid #ef6c00', borderLeft: '1px solid #ffe0b2' }}>
                    <div className="stock-header">
                        <h4 style={{ margin: 0, color: '#e65100', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem' }}>
                            <FaExclamationTriangle size={24} /> Productos con Stock Bajo
                        </h4>
                        <div className="stock-filters">
                            {['Todos', 'Librería', 'Sellos'].map(cat => (<button key={cat} className={`stock-filter-btn ${filtroStock === cat ? 'active' : ''}`} onClick={() => setFiltroStock(cat)}>{cat}</button>))}
                        </div>
                    </div>

                    {/* LISTA STOCK SCROLLABLE */}
                    <div className="stock-list" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                        {stockBajo.length > 0 ? (
                            stockBajo.map(p => (
                                <div key={p.id} className="stock-item" onClick={() => irAEditarProducto(p)} title="Clic para editar producto">
                                    <div className="stock-info-wrapper">
                                        <span className="stock-name" style={{ fontSize: '1rem' }}>
                                            <FaBox style={{ color: '#bdbdbd', fontSize: '0.9rem' }} />
                                            {p.nombre} {p.marca ? `(${p.marca} ${p.modelo})` : ''}
                                        </span>
                                        {p.codigo && <span className="stock-code">{p.codigo}</span>}
                                        <span className="stock-qty" style={{ fontSize: '0.9rem', padding: '4px 10px' }}>Quedan: {p.stock_actual} (Min: {p.stock_minimo})</span>
                                    </div>
                                    <button className="stock-ignore-btn" onClick={(e) => ignorarAlerta(p, e)} title="Ignorar alerta (Poner Mínimo en 0)">
                                        <FaTrash size={16} />
                                    </button>
                                </div>
                            ))
                        ) : (
                            <div style={{ textAlign: 'center', color: '#888', fontStyle: 'italic', padding: '40px', fontSize: '1.1rem' }}>
                                <FaCheckCircle size={40} style={{ color: '#4caf50', marginBottom: '10px', display: 'block', margin: '0 auto 10px auto' }} />
                                No se registraron faltantes en {filtroStock === 'Todos' ? 'ninguna categoría' : filtroStock}.
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};




const Configuracion = ({ usuario, onLogout }) => {
    // Verificar que el usuario sea administrador
    if (!usuario || usuario.rol !== 'administrador') {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '70vh',
                padding: '40px'
            }}>
                <div style={{
                    background: 'white',
                    padding: '40px',
                    borderRadius: '15px',
                    boxShadow: '0 4px 15px rgba(0,0,0,0.1)',
                    maxWidth: '500px',
                    textAlign: 'center'
                }}>
                    <div style={{
                        fontSize: '80px',
                        marginBottom: '20px'
                    }}>
                        🔒
                    </div>
                    <h2 style={{
                        color: '#d32f2f',
                        marginBottom: '15px'
                    }}>
                        Acceso Restringido
                    </h2>
                    <p style={{
                        color: '#666',
                        fontSize: '16px',
                        lineHeight: '1.6',
                        marginBottom: '25px'
                    }}>
                        Esta sección está disponible únicamente para <strong>administradores</strong>.
                    </p>
                    <div style={{
                        background: '#fff3e0',
                        padding: '15px',
                        borderRadius: '8px',
                        border: '1px solid #ff9800',
                        marginBottom: '25px'
                    }}>
                        <p style={{
                            color: '#e65100',
                            fontSize: '14px',
                            margin: 0
                        }}>
                            <strong>Usuario actual:</strong> {usuario?.nombre || 'Sin sesión'}<br />
                            <strong>Rol:</strong> {usuario?.rol || 'No asignado'}
                        </p>
                    </div>
                    <p style={{
                        color: '#999',
                        fontSize: '14px',
                        fontStyle: 'italic'
                    }}>
                        Si necesitas acceso, contacta a un administrador del sistema.
                    </p>
                </div>
            </div>
        );
    }

    const [config, setConfig] = useState({
        nombre_interfaz: '',
        nombre_empresa: '',
        cuit: '',
        direccion: '',
        telefono: '',
        email: '',
        costo_urgencia_sello: '',
        costo_urgencia_trabajo: '',
        dia_entrega_sellos: 'Viernes',
        porcentaje_impuesto_adicional: '',
        dias_alerta_precaucion: '',
        dias_alerta_urgente: '',
        password_registro_admin: '1234',
        whatsapp_orden_terminada: '¡Hola {cliente}! 👋\n\nTe informamos que tu trabajo *{trabajo}* ya está terminado. ✅\n\nFecha de entrega: {fecha}\n\nPuedes pasar a retirarlo cuando gustes. ¡Te esperamos! 😊',
        whatsapp_factura_enviada: 'Hola {cliente}! 👋\n\nTe enviamos tu factura:\n\n📄 N° {numero}\n💰 Total: ${total}\n\nGracias por tu compra! 🙌',
        whatsapp_consulta_orden: 'Hola {cliente}! 👋\n\nConsulta sobre tu orden:\n*{trabajo}*\n\n',
        whatsapp_recordatorio_entrega: 'Hola {cliente}! 👋\n\nTe recordamos que tu trabajo *{trabajo}* está listo para retirar.\n\nFecha de entrega: {fecha}\n\n¡Te esperamos! 😊'
    });
    const [usuarios, setUsuarios] = useState([]);
    const [tabActiva, setTabActiva] = useState('sistema');
    const [mostrarModalPassword, setMostrarModalPassword] = useState(false);
    const [passwordAdmin, setPasswordAdmin] = useState('');
    const [datosFacturacionTemp, setDatosFacturacionTemp] = useState(null);

    const [nuevoUsuario, setNuevoUsuario] = useState({ nombre: '', password: '', rol: 'empleado' });
    const [usuarioEditando, setUsuarioEditando] = useState(null);
    const [mostrarModalEditar, setMostrarModalEditar] = useState(false);
    const [datosEdicion, setDatosEdicion] = useState({ password: '', rol: 'empleado' });

    useEffect(() => {
        axios.get(`${API_URL}/configuracion`).then(r => setConfig(r.data));
        axios.get(`${API_URL}/usuarios`).then(r => setUsuarios(r.data));
    }, []);

    const guardar = (e) => {
        e.preventDefault();
        axios.put(`${API_URL}/configuracion`, config)
            .then(() => Swal.fire('Guardado', 'Configuración actualizada correctamente.', 'success'))
            .catch(() => Swal.fire('Error', 'No se pudo guardar la configuración.', 'error'));
    };

    const solicitarGuardarFacturacion = (e) => {
        e.preventDefault();
        setDatosFacturacionTemp(config);
        setMostrarModalPassword(true);
    };

    const validarYGuardarFacturacion = async () => {
        if (!passwordAdmin) {
            return Swal.fire('Error', 'Debes ingresar la contraseña de administrador', 'warning');
        }

        if (passwordAdmin !== config.password_registro_admin) {
            setPasswordAdmin('');
            return Swal.fire('Error', 'Contraseña incorrecta', 'error');
        }

        try {
            await axios.put(`${API_URL}/configuracion`, datosFacturacionTemp);
            setMostrarModalPassword(false);
            setPasswordAdmin('');
            Swal.fire('Guardado', 'Datos de facturación actualizados correctamente.', 'success');
        } catch (err) {
            Swal.fire('Error', 'No se pudo guardar la configuración.', 'error');
        }
    };

    const agregarUsuario = async () => {
        if (!nuevoUsuario.nombre || !nuevoUsuario.password) {
            return Swal.fire('Datos incompletos', 'Debes ingresar nombre y contraseña.', 'warning');
        }

        try {
            await axios.post(`${API_URL}/usuarios`, {
                nombre: nuevoUsuario.nombre,
                password: nuevoUsuario.password,
                rol: nuevoUsuario.rol
            });

            setNuevoUsuario({ nombre: '', password: '', rol: 'empleado' });
            const res = await axios.get(`${API_URL}/usuarios`);
            setUsuarios(res.data);

            Swal.fire({
                icon: 'success',
                title: 'Usuario Creado',
                text: `Usuario "${nuevoUsuario.nombre}" creado como ${nuevoUsuario.rol}`,
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 3000
            });
        } catch (err) {
            Swal.fire('Error', err.response?.data?.error || 'No se pudo crear el usuario', 'error');
        }
    };

    const abrirEdicion = (usr) => {
        setUsuarioEditando(usr);
        setDatosEdicion({ password: '', rol: usr.rol });
        setMostrarModalEditar(true);
    };

    const guardarEdicion = async () => {
        if (!datosEdicion.password && datosEdicion.rol === usuarioEditando.rol) {
            setMostrarModalEditar(false);
            return Swal.fire('Sin cambios', 'No se detectó ningún cambio para guardar.', 'info');
        }

        setMostrarModalEditar(false);

        try {
            const payload = { rol: datosEdicion.rol };
            if (datosEdicion.password) {
                payload.password = datosEdicion.password;
            }

            await axios.put(`${API_URL}/usuarios/${usuarioEditando.id}`, payload);

            setUsuarioEditando(null);

            const res = await axios.get(`${API_URL}/usuarios`);
            setUsuarios(res.data);

            Swal.fire('Actualizado', 'Usuario modificado correctamente', 'success');
        } catch (err) {
            console.error('Error al actualizar:', err);
            Swal.fire('Error', err.response?.data?.error || 'No se pudo actualizar el usuario', 'error');
        }
    };

    const borrarUsuario = async (id) => {
        const usuarioAEliminar = usuarios.find(u => u.id === id);
        if (!usuarioAEliminar) return;

        const esMiUsuario = usuario && usuario.id === id;

        const { value: passwordActual } = await Swal.fire({
            title: '🔒 Verificación de Identidad',
            html: esMiUsuario ?
                `<p style="color:#d32f2f"><strong>⚠️ ADVERTENCIA:</strong> Estás a punto de eliminar <strong>tu propia cuenta</strong>.</p>
                 <p>Se cerrará tu sesión inmediatamente.</p>
                 <p style="margin-top:15px; padding:10px; background:#fff3e0; border-left:4px solid #ff9800">
                 <strong>Nota:</strong> El usuario será eliminado, pero los registros asociados (órdenes, movimientos) permanecerán en el sistema.
                 </p>` :
                `<p>Vas a eliminar al usuario <strong>${usuarioAEliminar.nombre}</strong>.</p>
                 <p style="margin-top:15px; padding:10px; background:#fff3e0; border-left:4px solid #ff9800">
                 <strong>Nota:</strong> El usuario será eliminado, pero los registros asociados (órdenes, movimientos) permanecerán en el sistema.
                 </p>`,
            input: 'password',
            inputLabel: 'Ingresa TU contraseña (usuario actual) para confirmar',
            inputPlaceholder: 'Tu contraseña',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: 'Continuar',
            cancelButtonText: 'Cancelar',
            inputValidator: (value) => {
                if (!value) return 'Debes ingresar tu contraseña';
            }
        });

        if (!passwordActual) return;

        try {
            await axios.post(`${API_URL}/auth/login`, {
                nombre: usuario.nombre,
                password: passwordActual
            });
        } catch (err) {
            return Swal.fire('Error', 'Contraseña incorrecta', 'error');
        }

        const { value: nombreConfirmacion } = await Swal.fire({
            title: '⚠️ Confirmación Final',
            html: `<p>Para confirmar la eliminación, escribe el nombre del usuario:</p>
                   <p style="text-align:center; font-size:20px; font-weight:bold; color:#d32f2f; margin:15px 0">${usuarioAEliminar.nombre}</p>`,
            input: 'text',
            inputPlaceholder: 'Escribe el nombre exacto',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: 'ELIMINAR DEFINITIVAMENTE',
            cancelButtonText: 'Cancelar',
            inputValidator: (value) => {
                if (value !== usuarioAEliminar.nombre) {
                    return 'El nombre no coincide';
                }
            }
        });

        if (!nombreConfirmacion) return;

        try {
            await axios.delete(`${API_URL}/usuarios/${id}`);

            if (esMiUsuario) {
                Swal.fire({
                    icon: 'success',
                    title: 'Cuenta Eliminada',
                    text: 'Tu cuenta ha sido eliminada. Cerrando sesión...',
                    timer: 2000,
                    showConfirmButton: false
                }).then(() => {
                    onLogout();
                });
            } else {
                const res = await axios.get(`${API_URL}/usuarios`);
                setUsuarios(res.data);
                Swal.fire('Eliminado', `Usuario "${usuarioAEliminar.nombre}" eliminado. Los registros asociados permanecen en el sistema.`, 'success');
            }
        } catch (err) {
            Swal.fire('Error', err.response?.data?.error || 'No se pudo eliminar el usuario', 'error');
        }
    };

    return (
        <div>
            <div className="module-header"><h1>Configuración</h1></div>

            {/* Tabs de navegación */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '2px solid #eee' }}>
                <button
                    onClick={() => setTabActiva('sistema')}
                    style={{
                        padding: '12px 24px',
                        border: 'none',
                        borderBottom: tabActiva === 'sistema' ? '3px solid #0d47a1' : '3px solid transparent',
                        background: tabActiva === 'sistema' ? '#e3f2fd' : 'transparent',
                        color: tabActiva === 'sistema' ? '#0d47a1' : '#666',
                        fontWeight: tabActiva === 'sistema' ? 'bold' : 'normal',
                        cursor: 'pointer',
                        transition: 'all 0.3s'
                    }}>
                    Parámetros del Sistema
                </button>
                <button
                    onClick={() => setTabActiva('whatsapp')}
                    style={{
                        padding: '12px 24px',
                        border: 'none',
                        borderBottom: tabActiva === 'whatsapp' ? '3px solid #25d366' : '3px solid transparent',
                        background: tabActiva === 'whatsapp' ? '#e8f5e9' : 'transparent',
                        color: tabActiva === 'whatsapp' ? '#25d366' : '#666',
                        fontWeight: tabActiva === 'whatsapp' ? 'bold' : 'normal',
                        cursor: 'pointer',
                        transition: 'all 0.3s'
                    }}>
                    <FaWhatsapp style={{ marginRight: '5px' }} /> WhatsApp
                </button>
                <button
                    onClick={() => setTabActiva('drive')}
                    style={{
                        padding: '12px 24px',
                        border: 'none',
                        borderBottom: tabActiva === 'drive' ? '3px solid #4285f4' : '3px solid transparent',
                        background: tabActiva === 'drive' ? '#e8f0fe' : 'transparent',
                        color: tabActiva === 'drive' ? '#4285f4' : '#666',
                        fontWeight: tabActiva === 'drive' ? 'bold' : 'normal',
                        cursor: 'pointer',
                        transition: 'all 0.3s'
                    }}>
                    <FaFolderOpen style={{ marginRight: '5px' }} /> Google Drive
                </button>
                <button
                    onClick={() => setTabActiva('mercadopago')}
                    style={{
                        padding: '12px 24px',
                        border: 'none',
                        borderBottom: tabActiva === 'mercadopago' ? '3px solid #00B1EA' : '3px solid transparent',
                        background: tabActiva === 'mercadopago' ? '#E6F7FF' : 'transparent',
                        color: tabActiva === 'mercadopago' ? '#00B1EA' : '#666',
                        fontWeight: tabActiva === 'mercadopago' ? 'bold' : 'normal',
                        cursor: 'pointer',
                        transition: 'all 0.3s'
                    }}>
                    💳 Mercado Pago
                </button>
                <button
                    onClick={() => setTabActiva('facturacion')}
                    style={{
                        padding: '12px 24px',
                        border: 'none',
                        borderBottom: tabActiva === 'facturacion' ? '3px solid #d32f2f' : '3px solid transparent',
                        background: tabActiva === 'facturacion' ? '#ffebee' : 'transparent',
                        color: tabActiva === 'facturacion' ? '#d32f2f' : '#666',
                        fontWeight: tabActiva === 'facturacion' ? 'bold' : 'normal',
                        cursor: 'pointer',
                        transition: 'all 0.3s'
                    }}>
                    🔒 Datos de Facturación
                </button>
                <button
                    onClick={() => setTabActiva('usuarios')}
                    style={{
                        padding: '12px 24px',
                        border: 'none',
                        borderBottom: tabActiva === 'usuarios' ? '3px solid #2e7d32' : '3px solid transparent',
                        background: tabActiva === 'usuarios' ? '#e8f5e9' : 'transparent',
                        color: tabActiva === 'usuarios' ? '#2e7d32' : '#666',
                        fontWeight: tabActiva === 'usuarios' ? 'bold' : 'normal',
                        cursor: 'pointer',
                        transition: 'all 0.3s'
                    }}>
                    Gestión de Usuarios
                </button>
            </div>

            {/* Contenido de Parámetros del Sistema */}
            {tabActiva === 'sistema' && (
                <div style={{ background: 'white', padding: '25px', borderRadius: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
                    <form onSubmit={guardar}>
                        <h4 style={{ color: '#0d47a1', marginBottom: '15px' }}>Interfaz del Sistema</h4>
                        <div className="form-group"><label>Nombre del Sistema (aparece en login y header)</label><input className="form-input" value={config.nombre_interfaz} onChange={e => setConfig({ ...config, nombre_interfaz: e.target.value })} placeholder="Ej: Gráfica DC" /></div>

                        <h4 style={{ marginTop: '20px', color: '#0d47a1' }}>Costos Extra Automáticos</h4>
                        <div className="row">
                            <div className="col"><label>Urgencia Sellos ($)</label><input type="number" className="form-input" value={config.costo_urgencia_sello} onChange={e => setConfig({ ...config, costo_urgencia_sello: e.target.value })} /></div>
                            <div className="col"><label>Urgencia Gráfica ($)</label><input type="number" className="form-input" value={config.costo_urgencia_trabajo} onChange={e => setConfig({ ...config, costo_urgencia_trabajo: e.target.value })} /></div>
                        </div>

                        <h4 style={{ marginTop: '20px', color: '#0d47a1' }}>Logística Sellos</h4>
                        <div className="form-group">
                            <label>Día de Entrega Semanal (Para no urgentes)</label>
                            <select className="form-input" value={config.dia_entrega_sellos || 'Viernes'} onChange={e => setConfig({ ...config, dia_entrega_sellos: e.target.value })}>
                                <option value="Lunes">Lunes</option>
                                <option value="Martes">Martes</option>
                                <option value="Miércoles">Miércoles</option>
                                <option value="Jueves">Jueves</option>
                                <option value="Viernes">Viernes</option>
                            </select>
                        </div>

                        <h4 style={{ marginTop: '20px', color: '#ef6c00' }}>Alertas de Tablero (Días)</h4>
                        <div className="row">
                            <div className="col"><label>Límite "A Tiempo" (días)</label><input type="number" className="form-input" value={config.dias_alerta_precaucion} onChange={e => setConfig({ ...config, dias_alerta_precaucion: e.target.value })} /></div>
                            <div className="col"><label>Inicio "Urgente" (días)</label><input type="number" className="form-input" value={config.dias_alerta_urgente} onChange={e => setConfig({ ...config, dias_alerta_urgente: e.target.value })} /></div>
                        </div>

                        <button className="btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: '25px' }}>GUARDAR CAMBIOS</button>
                    </form>
                </div>
            )}

            {/* Contenido de Mensajes WhatsApp */}
            {tabActiva === 'whatsapp' && (
                <div style={{ background: 'white', padding: '25px', borderRadius: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
                    <div style={{ background: '#e8f5e9', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #25d366' }}>
                        <strong style={{ color: '#1b5e20' }}><FaWhatsapp style={{ marginRight: '5px' }} /> Plantillas de Mensajes</strong>
                        <p style={{ margin: '5px 0 0 0', color: '#666' }}>Personaliza los mensajes automáticos que se enviarán por WhatsApp. Puedes usar variables entre llaves: {'{cliente}'}, {'{trabajo}'}, {'{fecha}'}, {'{numero}'}, {'{total}'}</p>
                    </div>

                    <form onSubmit={guardar}>
                        <div style={{ marginBottom: '20px' }}>
                            <h4 style={{ color: '#25d366', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FaCheckCircle /> Orden Terminada
                            </h4>
                            <p style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>
                                Se envía cuando se marca una orden como "Terminado". Variables disponibles: {'{cliente}'}, {'{trabajo}'}, {'{fecha}'}
                            </p>
                            <textarea
                                className="form-input"
                                rows="5"
                                value={config.whatsapp_orden_terminada || ''}
                                onChange={e => setConfig({ ...config, whatsapp_orden_terminada: e.target.value })}
                                placeholder="¡Hola {cliente}! Tu trabajo {trabajo} está terminado..."
                                style={{ fontFamily: 'monospace', fontSize: '13px' }}
                            />
                        </div>

                        <div style={{ marginBottom: '20px' }}>
                            <h4 style={{ color: '#25d366', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FaFileInvoiceDollar /> Factura Enviada
                            </h4>
                            <p style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>
                                Para enviar facturas al cliente. Variables disponibles: {'{cliente}'}, {'{numero}'}, {'{total}'}
                            </p>
                            <textarea
                                className="form-input"
                                rows="5"
                                value={config.whatsapp_factura_enviada || ''}
                                onChange={e => setConfig({ ...config, whatsapp_factura_enviada: e.target.value })}
                                placeholder="Hola {cliente}! Te enviamos tu factura N° {numero}..."
                                style={{ fontFamily: 'monospace', fontSize: '13px' }}
                            />
                        </div>

                        <div style={{ marginBottom: '20px' }}>
                            <h4 style={{ color: '#25d366', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FaEnvelope /> Consulta sobre Orden
                            </h4>
                            <p style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>
                                Se usa al hacer click manual en el botón de WhatsApp de la tabla. Variables disponibles: {'{cliente}'}, {'{trabajo}'}
                            </p>
                            <textarea
                                className="form-input"
                                rows="4"
                                value={config.whatsapp_consulta_orden || ''}
                                onChange={e => setConfig({ ...config, whatsapp_consulta_orden: e.target.value })}
                                placeholder="Hola {cliente}! Consulta sobre tu orden {trabajo}..."
                                style={{ fontFamily: 'monospace', fontSize: '13px' }}
                            />
                        </div>

                        <div style={{ marginBottom: '20px' }}>
                            <h4 style={{ color: '#25d366', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FaExclamationTriangle /> Recordatorio de Entrega
                            </h4>
                            <p style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>
                                Para recordarle al cliente que su trabajo está listo. Variables disponibles: {'{cliente}'}, {'{trabajo}'}, {'{fecha}'}
                            </p>
                            <textarea
                                className="form-input"
                                rows="5"
                                value={config.whatsapp_recordatorio_entrega || ''}
                                onChange={e => setConfig({ ...config, whatsapp_recordatorio_entrega: e.target.value })}
                                placeholder="Hola {cliente}! Te recordamos que tu trabajo está listo..."
                                style={{ fontFamily: 'monospace', fontSize: '13px' }}
                            />
                        </div>

                        <div style={{ background: '#fff3e0', padding: '15px', borderRadius: '8px', marginBottom: '20px' }}>
                            <strong style={{ color: '#e65100' }}>💡 Consejos:</strong>
                            <ul style={{ margin: '10px 0 0 20px', color: '#666' }}>
                                <li>Usa emojis para hacer los mensajes más amigables 😊</li>
                                <li>Mantén los mensajes claros y profesionales</li>
                                <li>Las variables se reemplazarán automáticamente con los datos reales</li>
                                <li>Puedes usar asteriscos (*texto*) para texto en negrita en WhatsApp</li>
                            </ul>
                        </div>

                        <button className="btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: '25px' }}>
                            <FaWhatsapp style={{ marginRight: '8px' }} /> GUARDAR MENSAJES
                        </button>
                    </form>
                </div>
            )}

            {/* Contenido de Google Drive */}
            {tabActiva === 'drive' && (
                <div style={{ background: 'white', padding: '25px', borderRadius: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
                    <div style={{ background: '#e8f0fe', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #4285f4' }}>
                        <strong style={{ color: '#1967d2', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <FaFolderOpen /> Respaldo en Google Drive
                        </strong>
                        <p style={{ margin: '5px 0 0 0', color: '#666' }}>
                            Los PDFs SIEMPRE se guardan en tu disco local. Google Drive es un respaldo adicional en la nube que permite compartir links por WhatsApp.
                        </p>
                    </div>

                    <form onSubmit={guardar}>
                        {/* Switch para activar/desactivar Drive */}
                        <div style={{ background: '#fff', padding: '20px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #4285f4' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                <div>
                                    <strong style={{ color: '#1967d2', fontSize: '16px' }}>☁️ Subida Automática a Google Drive</strong>
                                    <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '14px' }}>
                                        {config.drive_habilitado
                                            ? '✅ Activado: Los PDFs se suben automáticamente a Drive'
                                            : '❌ Desactivado: Solo se guardan en local'}
                                    </p>
                                </div>
                                <label style={{ position: 'relative', display: 'inline-block', width: '60px', height: '34px', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={config.drive_habilitado || false}
                                        onChange={e => setConfig({ ...config, drive_habilitado: e.target.checked })}
                                        style={{ opacity: 0, width: 0, height: 0 }}
                                    />
                                    <span style={{
                                        position: 'absolute',
                                        cursor: 'pointer',
                                        top: 0, left: 0, right: 0, bottom: 0,
                                        backgroundColor: config.drive_habilitado ? '#4285f4' : '#ccc',
                                        transition: '0.4s',
                                        borderRadius: '34px'
                                    }}>
                                        <span style={{
                                            position: 'absolute',
                                            content: '',
                                            height: '26px', width: '26px',
                                            left: config.drive_habilitado ? '30px' : '4px',
                                            bottom: '4px',
                                            backgroundColor: 'white',
                                            transition: '0.4s',
                                            borderRadius: '50%'
                                        }}></span>
                                    </span>
                                </label>
                            </div>
                        </div>

                        <div style={{ background: '#fff8e1', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #ffd54f' }}>
                            <strong style={{ color: '#f57f17' }}>🗑️ Gestor de Limpieza Automática</strong>
                            <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '14px' }}>
                                Configura cuántos días los archivos permanecerán en Google Drive. Al vencer, se eliminan automáticamente de la nube (el PDF local nunca se borra).
                            </p>
                        </div>

                        <div className="row" style={{ marginBottom: '20px' }}>
                            <div className="col">
                                <label style={{ fontWeight: 'bold', color: '#0d47a1', marginBottom: '8px', display: 'block' }}>
                                    📄 Retención de Facturas (días)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    className="form-input"
                                    value={config.drive_retencion_facturas || 0}
                                    onChange={e => setConfig({ ...config, drive_retencion_facturas: parseInt(e.target.value) || 0 })}
                                    style={{ fontSize: '16px' }}
                                    disabled={!config.drive_habilitado}
                                />
                                <small style={{ color: '#666', display: 'block', marginTop: '5px' }}>
                                    {config.drive_retencion_facturas > 0
                                        ? `Se eliminan después de ${config.drive_retencion_facturas} días desde la subida`
                                        : '0 = Tiempo indefinido (nunca se borran de Drive)'}
                                </small>
                            </div>

                            <div className="col">
                                <label style={{ fontWeight: 'bold', color: '#0d47a1', marginBottom: '8px', display: 'block' }}>
                                    📋 Retención de Presupuestos (días)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    className="form-input"
                                    value={config.drive_retencion_presupuestos || 7}
                                    onChange={e => setConfig({ ...config, drive_retencion_presupuestos: parseInt(e.target.value) || 0 })}
                                    style={{ fontSize: '16px' }}
                                    disabled={!config.drive_habilitado}
                                />
                                <small style={{ color: '#666', display: 'block', marginTop: '5px' }}>
                                    {config.drive_retencion_presupuestos > 0
                                        ? `Se eliminan después de ${config.drive_retencion_presupuestos} días desde la subida`
                                        : '0 = Tiempo indefinido (nunca se borran)'}
                                </small>
                            </div>
                        </div>

                        <div style={{ background: '#e3f2fd', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #90caf9' }}>
                            <strong style={{ color: '#1565c0' }}>⏰ Funcionamiento de la Limpieza</strong>
                            <ul style={{ margin: '10px 0 0 20px', color: '#666', fontSize: '14px', lineHeight: '1.6' }}>
                                <li>La limpieza automática se ejecuta <strong>cada 24 horas</strong></li>
                                <li>Se cuentan los días desde la <strong>fecha de subida</strong> del archivo</li>
                                <li>Solo se eliminan archivos de <strong>Google Drive</strong>, nunca los locales</li>
                                <li>Cambios en retención aplican en la próxima limpieza (máx. 24h)</li>
                            </ul>
                        </div>

                        {/* LIMPIEZA MANUAL POR FECHA */}
                        <div style={{ background: '#fff3e0', padding: '20px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #ff9800' }}>
                            <strong style={{ color: '#e65100', fontSize: '16px' }}>🗑️ Limpieza Manual por Fecha</strong>
                            <p style={{ margin: '10px 0', color: '#666', fontSize: '14px' }}>
                                Elimina manualmente todos los archivos de Google Drive subidos <strong>hasta la fecha seleccionada</strong> (inclusive).
                            </p>

                            <div style={{ background: '#ffebee', padding: '12px', borderRadius: '6px', marginBottom: '15px', border: '1px solid #ef5350' }}>
                                <strong style={{ color: '#c62828' }}>⚠️ ADVERTENCIA:</strong>
                                <ul style={{ margin: '8px 0 0 20px', color: '#666', fontSize: '13px' }}>
                                    <li>Esta acción es <strong>IRREVERSIBLE</strong></li>
                                    <li>Los archivos se eliminarán permanentemente de Google Drive</li>
                                    <li>Los PDFs locales NO se eliminarán (quedan en tu disco)</li>
                                    <li>Los links de WhatsApp dejarán de funcionar para esos archivos</li>
                                </ul>
                            </div>

                            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={{ fontWeight: 'bold', color: '#e65100', marginBottom: '8px', display: 'block' }}>
                                        Eliminar archivos subidos hasta:
                                    </label>
                                    <input
                                        type="date"
                                        max={new Date().toISOString().split('T')[0]}
                                        className="form-input"
                                        id="fechaLimpiezaManual"
                                        style={{ fontSize: '16px' }}
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const fechaInput = document.getElementById('fechaLimpiezaManual').value;
                                        if (!fechaInput) {
                                            return Swal.fire('Error', 'Selecciona una fecha primero', 'error');
                                        }

                                        const fechaFormateada = new Date(fechaInput + 'T00:00:00').toLocaleDateString('es-AR');

                                        const confirmar = await Swal.fire({
                                            title: '⚠️ ¿Estás seguro?',
                                            html: `Se eliminarán <strong>TODOS</strong> los archivos de Google Drive subidos hasta:<br><br><span style="font-size:18px; color:#d32f2f">${fechaFormateada}</span><br><br>Esta acción NO se puede deshacer.<br><br>Para confirmar, escribe: <strong>ELIMINAR</strong>`,
                                            input: 'text',
                                            inputPlaceholder: 'Escribe ELIMINAR',
                                            icon: 'warning',
                                            showCancelButton: true,
                                            confirmButtonColor: '#d33',
                                            cancelButtonColor: '#999',
                                            confirmButtonText: 'SÍ, ELIMINAR',
                                            cancelButtonText: 'Cancelar',
                                            inputValidator: (value) => {
                                                if (value !== 'ELIMINAR') {
                                                    return 'Debes escribir ELIMINAR para confirmar';
                                                }
                                            }
                                        });

                                        if (!confirmar.isConfirmed) return;

                                        Swal.fire({
                                            title: 'Eliminando archivos...',
                                            html: 'Por favor espera',
                                            allowOutsideClick: false,
                                            didOpen: () => Swal.showLoading()
                                        });

                                        try {
                                            const response = await axios.post(`${API_URL}/drive/limpiar-manual`, {
                                                fechaLimite: fechaInput
                                            });

                                            const { eliminados, total, detalles } = response.data;

                                            if (eliminados === 0) {
                                                Swal.fire({
                                                    icon: 'info',
                                                    title: 'Sin archivos para eliminar',
                                                    text: 'No se encontraron archivos en Drive anteriores a esa fecha'
                                                });
                                            } else {
                                                let detalleHtml = '';
                                                if (detalles && detalles.length > 0 && detalles.length <= 10) {
                                                    detalleHtml = '<ul style="text-align:left; max-height:200px; overflow-y:auto;">';
                                                    detalles.forEach(d => {
                                                        detalleHtml += `<li>${d.tipo} #${String(d.numero).padStart(8, '0')} - ${new Date(d.fecha).toLocaleDateString('es-AR')}</li>`;
                                                    });
                                                    detalleHtml += '</ul>';
                                                }

                                                Swal.fire({
                                                    icon: 'success',
                                                    title: '✅ Limpieza Completada',
                                                    html: `<p>Se eliminaron <strong>${eliminados}</strong> archivo(s) de Google Drive</p>${detalleHtml}<p style="color:#666; font-size:13px; margin-top:15px;">Los PDFs locales permanecen en tu disco</p>`,
                                                    confirmButtonText: 'Entendido'
                                                });

                                                document.getElementById('fechaLimpiezaManual').value = '';
                                            }
                                        } catch (error) {
                                            Swal.fire({
                                                icon: 'error',
                                                title: 'Error',
                                                text: error.response?.data?.error || 'No se pudo completar la limpieza'
                                            });
                                        }
                                    }}
                                    className="btn-primary"
                                    style={{
                                        background: '#d32f2f',
                                        padding: '12px 20px',
                                        whiteSpace: 'nowrap'
                                    }}
                                >
                                    🗑️ Limpiar Drive
                                </button>
                            </div>

                            <p style={{ margin: '15px 0 0 0', color: '#666', fontSize: '12px', fontStyle: 'italic' }}>
                                💡 Consejo: Antes de limpiar, verifica que tenés los PDFs en local (carpeta docs/clientes)
                            </p>
                        </div>

                        <div style={{ background: '#f5f5f5', padding: '15px', borderRadius: '8px', marginBottom: '20px' }}>
                            <strong style={{ color: '#333' }}>💡 Recomendaciones:</strong>
                            <ul style={{ margin: '10px 0 0 20px', color: '#666', fontSize: '14px', lineHeight: '1.6' }}>
                                <li><strong>Facturas:</strong> Dejar en 0 (indefinido) para cumplir con obligaciones legales</li>
                                <li><strong>Presupuestos:</strong> 7-15 días es suficiente (tiempo de decisión del cliente)</li>
                                <li>Si desactivás Drive, los links de WhatsApp seguirán funcionando para facturas ya subidas</li>
                                <li>Podés reactivar Drive en cualquier momento sin perder configuración</li>
                            </ul>
                        </div>

                        <div style={{ background: '#e8f5e9', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #81c784' }}>
                            <strong style={{ color: '#2e7d32' }}>✅ Estado del Respaldo Local</strong>
                            <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '14px' }}>
                                Todos los PDFs se guardan localmente en: <code style={{ background: '#fff', padding: '2px 6px', borderRadius: '3px' }}>docs/clientes/[nombre]/facturas|presupuestos/</code>
                            </p>
                            <p style={{ margin: '8px 0 0 0', color: '#2e7d32', fontSize: '13px', fontWeight: 'bold' }}>
                                ⚠️ Los archivos locales NUNCA se eliminan automáticamente
                            </p>
                        </div>

                        {/* Vincular otra cuenta de Google */}
                        <div style={{ background: '#FFF3E0', padding: '20px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #FF9800' }}>
                            <h4 style={{ color: '#E65100', marginTop: 0, marginBottom: '15px' }}>🔄 Cambiar Cuenta de Google Drive</h4>
                            <p style={{ color: '#666', fontSize: '14px', marginBottom: '15px' }}>
                                Si deseas vincular otra cuenta de Google, haz clic en el botón de abajo. Esto te redirigirá a Google para autorizar una nueva cuenta.
                            </p>

                            <div style={{ background: '#FFEBEE', padding: '12px', borderRadius: '6px', marginBottom: '15px', border: '1px solid #EF5350' }}>
                                <strong style={{ color: '#C62828' }}>⚠️ IMPORTANTE:</strong>
                                <ul style={{ margin: '8px 0 0 20px', color: '#666', fontSize: '13px', lineHeight: '1.6' }}>
                                    <li>Al cambiar de cuenta, los archivos ya subidos permanecerán en la cuenta anterior</li>
                                    <li>Los nuevos archivos se subirán a la nueva cuenta autorizada</li>
                                    <li>Asegúrate de tener acceso a la cuenta de Google que deseas vincular</li>
                                </ul>
                            </div>

                            <button
                                type="button"
                                onClick={async () => {
                                    const confirmar = await Swal.fire({
                                        title: '¿Vincular otra cuenta?',
                                        html: `<p>Se abrirá una ventana de Google para que autorices una nueva cuenta.</p>
                                               <p style="color:#666; margin-top:10px">Los archivos en la cuenta actual quedarán allí, pero los nuevos se subirán a la cuenta que autorices ahora.</p>`,
                                        icon: 'question',
                                        showCancelButton: true,
                                        confirmButtonColor: '#4285f4',
                                        cancelButtonColor: '#999',
                                        confirmButtonText: 'Sí, vincular nueva cuenta',
                                        cancelButtonText: 'Cancelar'
                                    });

                                    if (!confirmar.isConfirmed) return;

                                    try {
                                        Swal.fire({
                                            title: 'Generando URL de autorización...',
                                            allowOutsideClick: false,
                                            didOpen: () => Swal.showLoading()
                                        });

                                        const response = await axios.get(`${API_URL}/drive/reautorizar`);

                                        if (response.data.authUrl) {
                                            Swal.close();

                                            // Abrir ventana de autorización
                                            const authWindow = window.open(response.data.authUrl, 'Google Authorization', 'width=600,height=700');

                                            Swal.fire({
                                                icon: 'info',
                                                title: 'Autoriza en la ventana de Google',
                                                html: `<p>Se abrió una ventana de Google.</p>
                                                       <p style="margin-top:10px">Sigue estos pasos:</p>
                                                       <ol style="text-align:left; margin-left:40px; margin-top:10px">
                                                         <li>Selecciona la cuenta que deseas vincular</li>
                                                         <li>Otorga los permisos necesarios</li>
                                                         <li>Copia el código que aparece</li>
                                                         <li>Pégalo en el siguiente paso</li>
                                                       </ol>`,
                                                showCancelButton: true,
                                                confirmButtonText: 'Ya tengo el código',
                                                cancelButtonText: 'Cancelar',
                                                allowOutsideClick: false
                                            }).then(async (result) => {
                                                if (result.isConfirmed) {
                                                    if (authWindow) authWindow.close();

                                                    const { value: codigo } = await Swal.fire({
                                                        title: 'Ingresa el código de Google',
                                                        input: 'text',
                                                        inputLabel: 'Código de autorización',
                                                        inputPlaceholder: 'Pega aquí el código que obtuviste',
                                                        showCancelButton: true,
                                                        confirmButtonText: 'Vincular',
                                                        cancelButtonText: 'Cancelar',
                                                        inputValidator: (value) => {
                                                            if (!value) return 'Debes ingresar el código';
                                                        }
                                                    });

                                                    if (codigo) {
                                                        Swal.fire({
                                                            title: 'Vinculando cuenta...',
                                                            allowOutsideClick: false,
                                                            didOpen: () => Swal.showLoading()
                                                        });

                                                        try {
                                                            await axios.post(`${API_URL}/drive/guardar-token`, { code: codigo });

                                                            Swal.fire({
                                                                icon: 'success',
                                                                title: '✅ Cuenta vinculada',
                                                                text: 'La nueva cuenta de Google Drive se vinculó exitosamente. Los próximos archivos se subirán a esta cuenta.',
                                                                confirmButtonText: 'Entendido'
                                                            });
                                                        } catch (error) {
                                                            Swal.fire({
                                                                icon: 'error',
                                                                title: 'Error al vincular',
                                                                text: error.response?.data?.error || 'No se pudo vincular la cuenta',
                                                                confirmButtonText: 'Entendido'
                                                            });
                                                        }
                                                    }
                                                } else {
                                                    if (authWindow) authWindow.close();
                                                }
                                            });
                                        } else {
                                            throw new Error('No se recibió URL de autorización');
                                        }
                                    } catch (error) {
                                        Swal.fire({
                                            icon: 'error',
                                            title: 'Error',
                                            text: error.response?.data?.error || 'No se pudo iniciar el proceso de autorización',
                                            confirmButtonText: 'Entendido'
                                        });
                                    }
                                }}
                                className="btn-primary"
                                style={{
                                    width: '100%',
                                    justifyContent: 'center',
                                    background: '#4285f4',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px'
                                }}
                            >
                                🔄 VINCULAR OTRA CUENTA DE GOOGLE
                            </button>
                        </div>

                        <button className="btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: '25px' }}>
                            <FaFolderOpen style={{ marginRight: '8px' }} /> GUARDAR CONFIGURACIÓN
                        </button>
                    </form>
                </div>
            )}

            {/* Contenido de Datos de Facturación */}
            {tabActiva === 'facturacion' && (
                <div style={{ background: 'white', padding: '25px', borderRadius: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
                    {usuario.rol !== 'administrador' && (
                        <div style={{ background: '#ffebee', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #d32f2f' }}>
                            <strong style={{ color: '#d32f2f' }}>🚫 ACCESO RESTRINGIDO</strong>
                            <p style={{ margin: '5px 0 0 0', color: '#666' }}>Solo los administradores pueden modificar los datos de facturación.</p>
                        </div>
                    )}
                    <div style={{ background: '#fff3e0', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #ff9800' }}>
                        <strong style={{ color: '#e65100' }}>⚠️ ZONA PROTEGIDA</strong>
                        <p style={{ margin: '5px 0 0 0', color: '#666' }}>Estos datos aparecen en las facturas y presupuestos. Requiere contraseña de administrador para guardar cambios.</p>
                    </div>

                    {/* Datos Fiscales - BLOQUEADOS */}
                    <div style={{ background: '#f5f5f5', padding: '20px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #ccc' }}>
                        <h4 style={{ color: '#666', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            🔒 Datos Fiscales (Vinculados a Certificados AFIP)
                        </h4>
                        <div style={{ background: '#e3f2fd', padding: '12px', borderRadius: '5px', marginBottom: '15px', fontSize: '13px', color: '#0d47a1' }}>
                            ℹ️ Estos datos están vinculados a los certificados AFIP y NO pueden modificarse desde aquí. Para cambiarlos, debes actualizar los certificados en el servidor.
                        </div>
                        <div className="row">
                            <div className="col">
                                <label style={{ color: '#666' }}>Razón Social / Nombre Comercial</label>
                                <input
                                    className="form-input"
                                    value={config.nombre_empresa}
                                    readOnly
                                    style={{ background: '#e0e0e0', cursor: 'not-allowed', color: '#666' }}
                                />
                            </div>
                            <div className="col">
                                <label style={{ color: '#666' }}>CUIT</label>
                                <input
                                    className="form-input"
                                    value={config.cuit}
                                    readOnly
                                    style={{ background: '#e0e0e0', cursor: 'not-allowed', color: '#666' }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Datos de Contacto - EDITABLES */}
                    <form onSubmit={solicitarGuardarFacturacion}>
                        <fieldset disabled={usuario.rol !== 'administrador'} style={{ border: 'none', padding: 0, margin: 0 }}>
                            <h4 style={{ color: '#d32f2f', marginBottom: '15px' }}>Datos de Contacto (Editables)</h4>
                            <div className="form-group"><label>Dirección</label><input className="form-input" value={config.direccion} onChange={e => setConfig({ ...config, direccion: e.target.value })} placeholder="Calle 123, Ciudad" /></div>
                            <div className="row">
                                <div className="col"><label>Teléfono</label><input className="form-input" value={config.telefono} onChange={e => setConfig({ ...config, telefono: e.target.value })} placeholder="3442-123456" /></div>
                                <div className="col"><label>Email</label><input type="email" className="form-input" value={config.email} onChange={e => setConfig({ ...config, email: e.target.value })} placeholder="contacto@empresa.com" /></div>
                            </div>

                            <h4 style={{ color: '#d32f2f', marginTop: '20px', marginBottom: '15px' }}>Parámetros Fiscales</h4>
                            <div className="form-group" style={{ background: '#ffebee', padding: '15px', borderRadius: '5px', border: '1px solid #ef9a9a' }}>
                                <label style={{ color: '#d32f2f', fontWeight: 'bold' }}>Porcentaje Impuesto Adicional (%)</label>
                                <input type="number" className="form-input" value={config.porcentaje_impuesto_adicional} onChange={e => setConfig({ ...config, porcentaje_impuesto_adicional: e.target.value })} placeholder="Ej: 21" />
                                <small style={{ color: '#666' }}>Este porcentaje se sumará a los productos al activar el switch en "Nueva Venta".</small>
                            </div>
                        </fieldset>

                        <button
                            className="btn-primary"
                            type="submit"
                            disabled={usuario.rol !== 'administrador'}
                            style={{
                                width: '100%',
                                justifyContent: 'center',
                                marginTop: '25px',
                                background: usuario.rol !== 'administrador' ? '#ccc' : '#d32f2f',
                                cursor: usuario.rol !== 'administrador' ? 'not-allowed' : 'pointer',
                                opacity: usuario.rol !== 'administrador' ? 0.6 : 1
                            }}
                        >
                            🔒 GUARDAR DATOS DE CONTACTO
                        </button>
                    </form>
                </div>
            )}

            {/* Contenido de Gestión de Usuarios */}
            {tabActiva === 'usuarios' && (
                <div style={{ background: 'white', padding: '25px', borderRadius: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
                    <h3 style={{ marginBottom: '20px' }}>Gestión de Usuarios</h3>

                    {/* Formulario para crear nuevo usuario */}
                    <div style={{ background: '#f5f5f5', padding: '20px', borderRadius: '8px', marginBottom: '25px' }}>
                        <h4 style={{ marginTop: 0, color: '#2e7d32' }}>Crear Nuevo Usuario</h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: '10px', alignItems: 'end' }}>
                            <div className="form-group" style={{ margin: 0 }}>
                                <label>Nombre de Usuario</label>
                                <input
                                    className="form-input"
                                    placeholder="Nombre"
                                    value={nuevoUsuario.nombre}
                                    onChange={e => setNuevoUsuario({ ...nuevoUsuario, nombre: e.target.value })}
                                />
                            </div>
                            <div className="form-group" style={{ margin: 0 }}>
                                <label>Contraseña</label>
                                <input
                                    type="password"
                                    className="form-input"
                                    placeholder="Contraseña"
                                    value={nuevoUsuario.password}
                                    onChange={e => setNuevoUsuario({ ...nuevoUsuario, password: e.target.value })}
                                />
                            </div>
                            <div className="form-group" style={{ margin: 0 }}>
                                <label>Rol</label>
                                <select
                                    className="form-input"
                                    value={nuevoUsuario.rol}
                                    onChange={e => setNuevoUsuario({ ...nuevoUsuario, rol: e.target.value })}
                                >
                                    <option value="empleado">Empleado</option>
                                    <option value="administrador">Administrador</option>
                                </select>
                            </div>
                            <button className="btn-primary" onClick={agregarUsuario} style={{ height: '40px' }}>
                                Crear Usuario
                            </button>
                        </div>
                    </div>

                    {/* Lista de usuarios */}
                    <h4 style={{ color: '#0d47a1' }}>Usuarios Registrados</h4>
                    <div style={{ background: '#fafafa', borderRadius: '8px', overflow: 'hidden' }}>
                        {usuarios.map((u, index) => (
                            <div
                                key={u.id}
                                style={{
                                    padding: '15px 20px',
                                    borderBottom: index < usuarios.length - 1 ? '1px solid #eee' : 'none',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    background: u.id === usuario?.id ? '#e3f2fd' : 'white'
                                }}
                            >
                                <div style={{ flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <strong style={{ fontSize: '16px' }}>{u.nombre}</strong>
                                        <span style={{
                                            fontSize: '11px',
                                            padding: '3px 8px',
                                            borderRadius: '12px',
                                            background: u.rol === 'administrador' ? '#d32f2f' : '#757575',
                                            color: 'white',
                                            fontWeight: 'bold'
                                        }}>
                                            {u.rol === 'administrador' ? 'ADMIN' : 'EMPLEADO'}
                                        </span>
                                        {u.id === usuario?.id && (
                                            <span style={{ fontSize: '11px', color: '#0d47a1', fontStyle: 'italic' }}>
                                                (sesión actual)
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: '12px', color: '#666', marginTop: '5px' }}>
                                        Creado: {new Date(u.fecha_creacion).toLocaleDateString()}
                                        {u.ultimo_acceso && ` • Último acceso: ${new Date(u.ultimo_acceso).toLocaleDateString()}`}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '10px' }}>
                                    <button
                                        onClick={() => abrirEdicion(u)}
                                        style={{
                                            padding: '8px 15px',
                                            background: '#0d47a1',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '5px',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px'
                                        }}
                                    >
                                        ✏️ Editar
                                    </button>
                                    <button
                                        onClick={() => borrarUsuario(u.id)}
                                        style={{
                                            padding: '8px 15px',
                                            background: '#d32f2f',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '5px',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px'
                                        }}
                                    >
                                        🗑️ Eliminar
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Modal para editar usuario */}
            {mostrarModalEditar && usuarioEditando && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9000 }}>
                    <div style={{ background: 'white', padding: '30px', borderRadius: '10px', maxWidth: '500px', width: '90%' }}>
                        <h3 style={{ marginTop: 0, color: '#0d47a1' }}>✏️ Editar Usuario: {usuarioEditando.nombre}</h3>
                        <p style={{ color: '#666', fontSize: '14px' }}>El nombre de usuario no se puede modificar. Puedes cambiar la contraseña y/o el rol.</p>

                        <div className="form-group">
                            <label>Nueva Contraseña <span style={{ color: '#999', fontSize: '12px' }}>(opcional - déjalo vacío para mantener la actual)</span></label>
                            <input
                                type="password"
                                className="form-input"
                                value={datosEdicion.password}
                                onChange={e => setDatosEdicion({ ...datosEdicion, password: e.target.value })}
                                placeholder="Dejar vacío para no cambiar"
                                autoFocus
                            />
                        </div>

                        <div className="form-group">
                            <label>Rol</label>
                            <select
                                className="form-input"
                                value={datosEdicion.rol}
                                onChange={e => setDatosEdicion({ ...datosEdicion, rol: e.target.value })}
                            >
                                <option value="empleado">Empleado</option>
                                <option value="administrador">Administrador</option>
                            </select>
                        </div>

                        <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                            <button
                                className="btn-secondary"
                                onClick={() => { setMostrarModalEditar(false); setUsuarioEditando(null); }}
                                style={{ flex: 1 }}
                            >
                                Cancelar
                            </button>
                            <button
                                className="btn-primary"
                                onClick={guardarEdicion}
                                style={{ flex: 1, background: '#2e7d32' }}
                            >
                                Guardar Cambios
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Contenido de Mercado Pago */}
            {tabActiva === 'mercadopago' && (
                <div style={{ background: 'white', padding: '25px', borderRadius: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
                    <div style={{ background: '#E6F7FF', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '2px solid #00B1EA' }}>
                        <strong style={{ color: '#0077CC', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            💳 Configuración de Mercado Pago
                        </strong>
                        <p style={{ margin: '5px 0 0 0', color: '#666' }}>
                            Configura tu Access Token de Mercado Pago para sincronizar pagos automáticamente.
                        </p>
                    </div>

                    <form onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                            await axios.put(`${API_URL}/configuracion`, {
                                mp_access_token: config.mp_access_token
                            });

                            // Verificar la configuración
                            const verificacion = await axios.get(`${API_URL}/mercadopago/verificar-config`);

                            if (verificacion.data.configurado) {
                                Swal.fire({
                                    icon: 'success',
                                    title: 'Configuración Guardada',
                                    html: `<p>Mercado Pago configurado correctamente</p>
                                           <p style="color:#666; margin-top:10px">
                                           <strong>Cuenta:</strong> ${verificacion.data.info?.first_name || ''} ${verificacion.data.info?.last_name || ''}<br>
                                           <strong>Email:</strong> ${verificacion.data.info?.email || ''}<br>
                                           <strong>ID:</strong> ${verificacion.data.info?.id || ''}
                                           </p>`,
                                    confirmButtonText: 'Entendido'
                                });
                            } else {
                                Swal.fire('Guardado', 'Configuración actualizada', 'success');
                            }
                        } catch (error) {
                            console.error('Error:', error);
                            Swal.fire('Error', error.response?.data?.error || 'No se pudo guardar la configuración', 'error');
                        }
                    }}>
                        <div style={{ background: '#FFF', padding: '20px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #E0E0E0' }}>
                            <h4 style={{ color: '#00B1EA', marginTop: 0, marginBottom: '15px' }}>Access Token</h4>

                            <div className="form-group">
                                <label style={{ fontWeight: 'bold', color: '#333', marginBottom: '8px', display: 'block' }}>
                                    🔑 Token de Acceso de Mercado Pago
                                </label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={config.mp_access_token || ''}
                                    onChange={e => setConfig({ ...config, mp_access_token: e.target.value })}
                                    placeholder="APP_USR-1234567890123456-123456-..."
                                    style={{ fontFamily: 'monospace', fontSize: '13px' }}
                                />
                                <small style={{ color: '#666', display: 'block', marginTop: '8px' }}>
                                    Tu Access Token de producción. Lo obtienes desde tu cuenta de Mercado Pago Developers.
                                </small>
                            </div>

                            <div style={{ background: '#FFF8E1', padding: '15px', borderRadius: '8px', marginTop: '20px', border: '1px solid #FFD54F' }}>
                                <strong style={{ color: '#F57F17' }}>📖 ¿Cómo obtener tu Access Token?</strong>
                                <ol style={{ margin: '10px 0 0 20px', color: '#666', fontSize: '14px', lineHeight: '1.8' }}>
                                    <li>Ingresa a <a href="https://www.mercadopago.com.ar/developers/panel/app" target="_blank" rel="noopener noreferrer" style={{ color: '#00B1EA', fontWeight: 'bold' }}>Mercado Pago Developers</a></li>
                                    <li>Crea una aplicación o selecciona una existente</li>
                                    <li>Ve a la sección "Credenciales"</li>
                                    <li>Copia el <strong>Access Token de Producción</strong></li>
                                    <li>Pégalo en el campo de arriba y guarda</li>
                                </ol>
                            </div>

                            <div style={{ background: '#E3F2FD', padding: '15px', borderRadius: '8px', marginTop: '20px', border: '1px solid #90CAF9' }}>
                                <strong style={{ color: '#1565C0' }}>✨ Funcionalidades:</strong>
                                <ul style={{ margin: '10px 0 0 20px', color: '#666', fontSize: '14px', lineHeight: '1.8' }}>
                                    <li>Sincronización automática de transferencias y pagos</li>
                                    <li>Registro de pagos directamente en caja</li>
                                    <li>Historial completo de movimientos</li>
                                    <li>Identificación automática del cliente por email</li>
                                </ul>
                            </div>
                        </div>

                        <button className="btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: '25px', background: '#00B1EA' }}>
                            💾 GUARDAR CONFIGURACIÓN DE MERCADO PAGO
                        </button>
                    </form>

                    {/* Botón para verificar configuración actual */}
                    <button
                        onClick={async () => {
                            try {
                                Swal.fire({
                                    title: 'Verificando...',
                                    allowOutsideClick: false,
                                    didOpen: () => Swal.showLoading()
                                });

                                const response = await axios.get(`${API_URL}/mercadopago/verificar-config`);

                                if (response.data.configurado) {
                                    Swal.fire({
                                        icon: 'success',
                                        title: '✅ Mercado Pago Configurado',
                                        html: `<div style="text-align:left">
                                                <p><strong>Estado:</strong> Activo</p>
                                                <p><strong>Nombre:</strong> ${response.data.info?.first_name || ''} ${response.data.info?.last_name || ''}</p>
                                                <p><strong>Email:</strong> ${response.data.info?.email || ''}</p>
                                                <p><strong>ID:</strong> ${response.data.info?.id || ''}</p>
                                                ${response.data.info?.nickname ? `<p><strong>Usuario:</strong> @${response.data.info.nickname}</p>` : ''}
                                               </div>`,
                                        confirmButtonText: 'Entendido'
                                    });
                                } else {
                                    Swal.fire({
                                        icon: 'warning',
                                        title: 'No Configurado',
                                        text: response.data.mensaje || 'Mercado Pago no está configurado',
                                        confirmButtonText: 'Entendido'
                                    });
                                }
                            } catch (error) {
                                Swal.fire({
                                    icon: 'error',
                                    title: 'Error',
                                    text: error.response?.data?.error || 'No se pudo verificar la configuración',
                                    confirmButtonText: 'Entendido'
                                });
                            }
                        }}
                        className="btn-secondary"
                        style={{ width: '100%', justifyContent: 'center', marginTop: '15px', borderColor: '#00B1EA', color: '#00B1EA' }}
                    >
                        🔍 VERIFICAR CONFIGURACIÓN ACTUAL
                    </button>
                </div>
            )}

            {/* Modal para solicitar contraseña */}
            {mostrarModalPassword && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
                    <div style={{ background: 'white', padding: '30px', borderRadius: '10px', maxWidth: '400px', width: '90%' }}>
                        <h3 style={{ marginTop: 0, color: '#d32f2f' }}>🔒 Verificación Requerida</h3>
                        <p style={{ color: '#666' }}>Estás modificando datos sensibles que aparecen en las facturas. Por seguridad, ingresa la contraseña de administrador.</p>
                        <div className="form-group">
                            <label>Contraseña de Administrador</label>
                            <input
                                type="password"
                                className="form-input"
                                value={passwordAdmin}
                                onChange={e => setPasswordAdmin(e.target.value)}
                                placeholder="Ingresa la contraseña"
                                autoFocus
                            />
                        </div>
                        <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                            <button className="btn-secondary" onClick={() => { setMostrarModalPassword(false); setPasswordAdmin(''); setConfig(datosFacturacionTemp); }} style={{ flex: 1 }}>Cancelar</button>
                            <button className="btn-primary" onClick={validarYGuardarFacturacion} style={{ flex: 1, background: '#2e7d32' }}>Confirmar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// COMPONENTE LOGIN
const Login = ({ onLogin }) => {
    const [usuarios, setUsuarios] = useState([]);
    const [usuarioSeleccionado, setUsuarioSeleccionado] = useState("");
    const [password, setPassword] = useState("");
    const [config, setConfig] = useState({});
    const [busqueda, setBusqueda] = useState("");
    const [mostrarLista, setMostrarLista] = useState(false);

    const [modoRegistro, setModoRegistro] = useState(false);
    const [nuevoNombre, setNuevoNombre] = useState("");
    const [nuevaPassword, setNuevaPassword] = useState("");
    const [passwordMaestra, setPasswordMaestra] = useState("");
    const [mostrarPasswordMaestra, setMostrarPasswordMaestra] = useState(false);

    const usuariosFiltrados = usuarios.filter(u =>
        u.nombre.toLowerCase().includes(busqueda.toLowerCase())
    );

    const nombreUsuarioSeleccionado = usuarios.find(u => u.id == usuarioSeleccionado)?.nombre || "";

    const seleccionarUsuario = (usuario) => {
        setUsuarioSeleccionado(usuario.id);
        setBusqueda(usuario.nombre);
        setMostrarLista(false);
    };

    useEffect(() => {
        cargarUsuarios();
        axios.get(`${API_URL}/configuracion`).then(r => setConfig(r.data)).catch(console.error);
    }, []);

    const cargarUsuarios = () => {
        axios.get(`${API_URL}/usuarios`)
            .then(r => setUsuarios(r.data))
            .catch(console.error);
    };

    const handleIngresar = async () => {
        if (!usuarioSeleccionado) {
            return Swal.fire('Falta Selección', 'Por favor, selecciona tu usuario.', 'warning');
        }

        if (!password) {
            return Swal.fire('Falta Contraseña', 'Por favor, ingresa tu contraseña.', 'warning');
        }

        try {
            const usuario = usuarios.find(u => u.id == usuarioSeleccionado);
            const response = await axios.post(`${API_URL}/auth/login`, {
                nombre: usuario.nombre,
                password: password
            });

            const Toast = Swal.mixin({
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2000,
                timerProgressBar: true
            });

            Toast.fire({
                icon: 'success',
                title: `¡Hola, ${response.data.nombre}!`
            });

            onLogin(response.data);
            setPassword("");

        } catch (err) {
            Swal.fire({
                icon: 'error',
                title: 'Acceso Denegado',
                text: err.response?.data?.error || 'Contraseña incorrecta',
                confirmButtonColor: '#d32f2f'
            });
        }
    };

    const handleRegistrar = async (e) => {
        e.preventDefault();

        if (!nuevoNombre.trim()) {
            return Swal.fire('Nombre Vacío', 'Por favor, escribe un nombre.', 'warning');
        }

        if (!nuevaPassword.trim()) {
            return Swal.fire('Contraseña Vacía', 'Por favor, establece una contraseña.', 'warning');
        }

        try {
            const response = await axios.post(`${API_URL}/auth/registro`, {
                nombre: nuevoNombre,
                password: nuevaPassword,
                passwordMaestra: passwordMaestra || null
            });

            const rolAsignado = response.data.rol === 'administrador' ? 'ADMINISTRADOR' : 'Empleado';

            Swal.fire({
                icon: 'success',
                title: '¡Registrado!',
                html: `Bienvenido, <strong>${nuevoNombre}</strong>!<br>Rol asignado: <strong>${rolAsignado}</strong><br><br>Ahora búscate en la lista e ingresa.`,
                confirmButtonText: 'Entendido'
            });

            setModoRegistro(false);
            setNuevoNombre("");
            setNuevaPassword("");
            setPasswordMaestra("");
            setMostrarPasswordMaestra(false);
            cargarUsuarios();

        } catch (err) {
            Swal.fire('Error', err.response?.data?.error || 'No se pudo registrar', 'error');
        }
    };

    return (
        <div style={{
            height: '100vh', width: '100vw', display: 'flex', justifyContent: 'center', alignItems: 'center',
            background: 'linear-gradient(135deg, #0d47a1 0%, #1565c0 100%)', position: 'absolute', top: 0, left: 0
        }}>
            <div style={{
                background: 'white', padding: '50px 40px', borderRadius: '15px',
                boxShadow: '0 20px 50px rgba(0,0,0,0.3)', textAlign: 'center', maxWidth: '450px', width: '100%'
            }}>
                <div style={{ marginBottom: '30px' }}>
                    <img src="/assets/logo.png" alt="Logo" style={{ width: '300px', marginBottom: '20px' }} />
                    <p style={{ color: '#666', margin: '5px 0 0', fontSize: '1.1rem' }}>Sistema de Gestión</p>
                </div>

                {!modoRegistro ? (
                    <>
                        <div style={{ marginBottom: '25px', textAlign: 'left', position: 'relative' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', color: '#444', fontSize: '0.9rem' }}>USUARIO</label>

                            {/* Input combobox */}
                            <div style={{ position: 'relative' }}>
                                <input
                                    type="text"
                                    className="form-input"
                                    placeholder="Busca o selecciona un usuario"
                                    value={busqueda}
                                    onChange={(e) => {
                                        setBusqueda(e.target.value);
                                        setMostrarLista(true);
                                        if (!e.target.value) setUsuarioSeleccionado("");
                                    }}
                                    onFocus={() => setMostrarLista(true)}
                                    style={{
                                        fontSize: '1.1rem', padding: '15px', paddingRight: '40px', borderRadius: '8px',
                                        border: '2px solid #e0e0e0', backgroundColor: '#f9f9f9',
                                        fontWeight: '500', color: '#333', cursor: 'text'
                                    }}
                                />
                                <div
                                    style={{ position: 'absolute', right: '15px', top: '50%', transform: 'translateY(-50%)', color: '#0d47a1', cursor: 'pointer', userSelect: 'none' }}
                                    onClick={() => setMostrarLista(!mostrarLista)}
                                >
                                    {mostrarLista ? '▲' : '▼'}
                                </div>

                                {/* Lista desplegable */}
                                {mostrarLista && (
                                    <div style={{
                                        position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '5px',
                                        backgroundColor: 'white', border: '2px solid #e0e0e0', borderRadius: '8px',
                                        maxHeight: '200px', overflowY: 'auto', zIndex: 1000,
                                        boxShadow: '0 4px 10px rgba(0,0,0,0.1)'
                                    }}>
                                        {usuariosFiltrados.length > 0 ? (
                                            usuariosFiltrados.map(u => (
                                                <div
                                                    key={u.id}
                                                    onClick={() => seleccionarUsuario(u)}
                                                    style={{
                                                        padding: '12px 15px', cursor: 'pointer',
                                                        backgroundColor: usuarioSeleccionado == u.id ? '#e3f2fd' : 'white',
                                                        borderBottom: '1px solid #f0f0f0',
                                                        fontWeight: usuarioSeleccionado == u.id ? '600' : '400',
                                                        color: '#333',
                                                        transition: 'background 0.2s'
                                                    }}
                                                    onMouseEnter={(e) => e.target.style.backgroundColor = '#f5f5f5'}
                                                    onMouseLeave={(e) => e.target.style.backgroundColor = usuarioSeleccionado == u.id ? '#e3f2fd' : 'white'}
                                                >
                                                    {u.nombre}
                                                </div>
                                            ))
                                        ) : (
                                            <div style={{ padding: '15px', color: '#999', textAlign: 'center', fontSize: '0.9rem' }}>
                                                No se encontraron usuarios
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div style={{ marginBottom: '25px', textAlign: 'left' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', color: '#444', fontSize: '0.9rem' }}>CONTRASEÑA</label>
                            <input
                                type="password"
                                className="form-input"
                                style={{
                                    fontSize: '1.1rem', padding: '15px', borderRadius: '8px',
                                    border: '2px solid #e0e0e0', backgroundColor: '#f9f9f9'
                                }}
                                placeholder="Ingresa tu contraseña"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                onKeyPress={(e) => e.key === 'Enter' && handleIngresar()}
                            />
                        </div>

                        <button onClick={handleIngresar} className="btn-primary" style={{ width: '100%', padding: '15px', fontSize: '1.1rem', justifyContent: 'center', marginBottom: '15px', boxShadow: '0 4px 10px rgba(13, 71, 161, 0.3)' }}>
                            INGRESAR
                        </button>

                        <div style={{ borderTop: '1px solid #eee', paddingTop: '15px' }}>
                            <button onClick={() => setModoRegistro(true)} style={{ background: 'none', border: 'none', color: '#0d47a1', cursor: 'pointer', textDecoration: 'underline', fontSize: '0.9rem' }}>
                                ¿No estás en la lista? Regístrate aquí
                            </button>
                        </div>
                    </>
                ) : (
                    /* MODO REGISTRO */
                    <form onSubmit={handleRegistrar}>
                        <h3 style={{ color: '#333', marginBottom: '20px' }}>Nuevo Usuario</h3>
                        <input
                            className="form-input"
                            autoFocus
                            placeholder="Tu Nombre (Ej: Juan)"
                            value={nuevoNombre}
                            onChange={e => setNuevoNombre(e.target.value)}
                            style={{ padding: '15px', fontSize: '1rem', marginBottom: '15px' }}
                        />
                        <input
                            type="password"
                            className="form-input"
                            placeholder="Contraseña"
                            value={nuevaPassword}
                            onChange={e => setNuevaPassword(e.target.value)}
                            style={{ padding: '15px', fontSize: '1rem', marginBottom: '15px' }}
                        />

                        <div style={{ marginBottom: '15px', textAlign: 'left' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', color: '#666', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={mostrarPasswordMaestra}
                                    onChange={e => setMostrarPasswordMaestra(e.target.checked)}
                                />
                                ¿Tenes clave de acceso de administrador? (Opcional)
                            </label>
                        </div>

                        {mostrarPasswordMaestra && (
                            <input
                                type="password"
                                className="form-input"
                                placeholder="Contraseña maestra de administrador"
                                value={passwordMaestra}
                                onChange={e => setPasswordMaestra(e.target.value)}
                                style={{ padding: '15px', fontSize: '1rem', marginBottom: '15px', background: '#fff3e0', border: '2px solid #ff9800' }}
                            />
                        )}

                        <div style={{ display: 'flex', gap: '10px' }}>
                            <button type="button" onClick={() => setModoRegistro(false)} className="btn-cancel" style={{ flex: 1, background: '#f5f5f5', color: '#333' }}>Volver</button>
                            <button type="submit" className="btn-primary" style={{ flex: 1, justifyContent: 'center' }}>Crear</button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};


// ==========================================
//          COMPONENTE MENU DESPLEGABLE
// ==========================================
const MainLayout = ({ children, usuario, onLogout }) => {
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [config, setConfig] = useState({});

    useEffect(() => {
        const handleResize = () => { if (window.innerWidth > 768) setMobileOpen(false); };
        window.addEventListener('resize', handleResize);
        axios.get(`${API_URL}/configuracion`).then(r => setConfig(r.data)).catch(console.error);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const sidebarClass = `sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`;

    return (
        <div className="app-container">
            <div className={`mobile-overlay ${mobileOpen ? 'show' : ''}`} onClick={() => setMobileOpen(false)}></div>

            <nav className={sidebarClass}>
                <div className="sidebar-header">
                    {!collapsed && <span className="logo-text">{config.nombre_interfaz || 'Gráfica DC'}</span>}
                    <button className="menu-toggle-btn" onClick={() => setCollapsed(!collapsed)}> <FaBars /> </button>
                </div>

                {!collapsed && (
                    <div style={{ padding: '15px', background: 'rgba(0,0,0,0.1)', margin: '10px', borderRadius: '8px' }}>
                        <div style={{ fontSize: '0.8rem', opacity: 0.8 }}>Usuario</div>
                        <div style={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span>{usuario.nombre}</span>
                            <span style={{
                                fontSize: '10px',
                                padding: '3px 8px',
                                borderRadius: '12px',
                                background: usuario.rol === 'administrador' ? '#ffffffff' : '#90a4ae',
                                color: usuario.rol === 'administrador' ? '#000' : '#fff',
                                fontWeight: 'bold',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                            }}>
                                {usuario.rol === 'administrador' ? 'ADMIN' : 'EMPLEADO'}
                            </span>
                        </div>
                    </div>
                )}

                <div className="menu-items">
                    <NavLink to="/" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaHome /></div><span className="link-text">Inicio</span></NavLink>
                    <NavLink to="/clientes" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaUsers /></div><span className="link-text">Clientes</span></NavLink>

                    <div style={{ margin: '10px 0', borderTop: '1px solid rgba(255,255,255,0.1)' }}></div>

                    <NavLink to="/caja" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaCashRegister /></div><span className="link-text">Caja</span></NavLink>
                    <NavLink to="/mercadopago" className="menu-link" onClick={() => setMobileOpen(false)}>
                        <div className="menu-icon"><FaCreditCard /></div>
                        <span className="link-text">Mercado Pago</span>
                    </NavLink>
                    <NavLink to="/cuentas-corrientes" className="menu-link" onClick={() => setMobileOpen(false)}>
                        <div className="menu-icon"><FaWallet /></div>
                        <span className="link-text">Cuentas Corrientes</span>
                    </NavLink>
                    <NavLink to="/ventas/nueva" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaShoppingCart /></div><span className="link-text">Nueva Venta</span></NavLink>
                    <NavLink to="/ordenes" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaClipboardList /></div><span className="link-text">Órdenes</span></NavLink>

                    <div style={{ margin: '10px 0', borderTop: '1px solid rgba(255,255,255,0.1)' }}></div>

                    <NavLink to="/productos" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaBox /></div><span className="link-text">Productos</span></NavLink>
                    <NavLink to="/historial" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaFileInvoiceDollar /></div><span className="link-text">Historial</span></NavLink>
                    <NavLink to="/config" className="menu-link" onClick={() => setMobileOpen(false)}><div className="menu-icon"><FaCog /></div><span className="link-text">Configuración</span></NavLink>
                </div>

                <div className="user-footer">
                    <button onClick={onLogout} style={{ width: '100%', background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: 'white', padding: '8px', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <FaLockOpen /> {!collapsed && <span style={{ marginLeft: '10px' }}>Salir</span>}
                    </button>
                </div>
            </nav>

            <main className="main-content">
                <button className="mobile-fab" onClick={() => setMobileOpen(true)}><FaBars /></button>
                {children}
            </main>
        </div>
    );
};


function App() {
    const [usuarioActive, setUsuarioActive] = useState(null);

    if (!usuarioActive) {
        return <Login onLogin={(u) => setUsuarioActive(u)} />;
    }

    return (
        <Router>
            <MainLayout usuario={usuarioActive} onLogout={() => setUsuarioActive(null)}>
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/clientes" element={<Clientes usuario={usuarioActive} />} />
                    <Route path="/caja" element={<Caja usuario={usuarioActive} />} />
                    <Route path="/mercadopago" element={<MercadoPago usuario={usuarioActive} />} />
                    <Route path="/cuentas-corrientes" element={<CuentasCorrientes usuario={usuarioActive} />} />
                    <Route path="/ventas/nueva" element={<NuevaVenta usuario={usuarioActive} />} />
                    <Route path="/ordenes" element={<Ordenes usuario={usuarioActive} />} />
                    <Route path="/productos" element={<Productos usuario={usuarioActive} />} />
                    <Route path="/historial" element={<HistorialUnificado />} />
                    <Route path="/config" element={<Configuracion usuario={usuarioActive} onLogout={() => setUsuarioActive(null)} />} />
                </Routes>
            </MainLayout>
        </Router>
    );
}

export default App;
