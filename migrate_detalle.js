const mysql = require('mysql2/promise');
require('dotenv').config();

(async () => {
    try {
        const conn = await mysql.createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASS,
            database: process.env.DB_NAME
        });

        console.log("Conectado a la base de datos.");

        // Intentar agregar columnas
        try {
            await conn.query("ALTER TABLE detalle_facturas ADD COLUMN modo_calculo VARCHAR(50) DEFAULT 'iva_real'");
            console.log("✅ Columna modo_calculo agregada.");
        } catch (e) {
            console.log("⚠️ Columna modo_calculo ya existe o error:", e.message);
        }

        try {
            await conn.query("ALTER TABLE detalle_facturas ADD COLUMN alicuota_utilizada DECIMAL(10,2) DEFAULT 0.00");
            console.log("✅ Columna alicuota_utilizada agregada.");
        } catch (e) {
            console.log("⚠️ Columna alicuota_utilizada ya existe o error:", e.message);
        }

        await conn.end();
    } catch (e) {
        console.error("❌ Error de conexión:", e);
    }
})();
