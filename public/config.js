/**
 * CONFIGURACIÓN DINÁMICA DE LA APLICACIÓN
 * 
 * Esta configuración es cargada en el HTML y accesible desde cualquier lugar
 * mediante window.APP_CONFIG
 * 
 * DESARROLLO: API_URL apunta a localhost:3001
 * PRODUCCIÓN: API_URL apunta a la IP del servidor del cliente
 */

window.APP_CONFIG = {
    // URL del backend (API REST)
    API_URL: "http://localhost:3001",
    
    // Email de contacto (mostrado en PDFs y contacto)
    SHOP_EMAIL: "frangianone@gmail.com",
    
    // Nombre de la aplicación
    APP_NAME: "Sistema Gráfica",
    
    // Versión de la aplicación
    VERSION: "1.0.0"
};

// Debug: Log cuando se carga la configuración
console.log("✅ Configuración cargada:", window.APP_CONFIG);