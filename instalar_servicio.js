const Service = require('node-windows').Service;
const path = require('path');
const fs = require('fs');

console.log('1. Iniciando script de instalación...');

// Verificar si existe el index.js antes de seguir
const scriptPath = path.join(__dirname, 'index.js');
console.log('2. Buscando archivo del servidor en:', scriptPath);

if (!fs.existsSync(scriptPath)) {
    console.error('❌ ERROR CRÍTICO: No se encuentra el archivo index.js en esta carpeta.');
    console.error('   Asegúrate de que instalar_servicio.js e index.js estén juntos.');
    process.exit(1);
}

// Creamos el objeto del servicio
const svc = new Service({
  name: 'Sistema Grafica Backend',
  description: 'Servidor Backend para el Sistema de Gestión de Gráfica.',
  script: scriptPath,
  nodeOptions: [
    '--harmony',
    '--max_old_space_size=4096'
  ]
});

// Escuchar eventos para saber qué pasa
svc.on('install', function(){
  console.log('✅ ¡ÉXITO! Servicio instalado en Windows.');
  console.log('🚀 Intentando iniciar el servicio...');
  svc.start();
});

svc.on('alreadyinstalled', function(){
  console.log('⚠️ AVISO: El servicio YA estaba instalado previamente.');
  console.log('🔄 Intentando iniciarlo por si estaba detenido...');
  svc.start();
});

svc.on('start', function(){
  console.log('🟢 El servicio se inició correctamente.');
  console.log('   Ya puedes cerrar esta ventana.');
});

svc.on('error', function(err){
    console.error('❌ ERROR del Servicio:', err);
});

svc.on('invalidinstallation', function(){
    console.error('❌ ERROR: Instalación inválida. Faltan permisos o archivos.');
});

// Ejecutar instalación
console.log('3. Solicitando permisos de Administrador para instalar...');
svc.install();