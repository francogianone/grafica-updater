const Service = require('node-windows').Service;
const path = require('path');

// Creamos el objeto del servicio
const svc = new Service({
  // EL NOMBRE DEBE SER EXACTAMENTE EL MISMO QUE EN LA INSTALACIÓN
  name: 'Sistema Grafica Backend',
  // Como este archivo está en la misma carpeta que index.js, apuntamos directo:
  script: path.join(__dirname, 'index.js')
});

// Escuchamos el evento "uninstall"
svc.on('uninstall', function(){
  console.log('✅ Servicio desinstalado correctamente.');
  console.log('El sistema ya no arrancará automáticamente con Windows.');
});

// Ejecutamos la desinstalación
svc.uninstall();