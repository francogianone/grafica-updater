// main.js ACTUALIZADO
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron'); // <--- 1. Importar ipcMain, dialog y shell
const path = require('path');

// Variable global para mantener la ventana de WhatsApp
let whatsappWindow = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "Sistema de Gestión",
    webPreferences: {
      // Configuración de seguridad recomendada para usar el puente (preload)
      nodeIntegration: false, 
      contextIsolation: true, 
      // <--- 2. Conectar el archivo preload.js
      preload: path.join(__dirname, 'preload.js') 
    },
    // icon: path.join(__dirname, '../dist/icon.png') 
  });

  win.setMenuBarVisibility(false); 

  const startUrl = process.env.ELECTRON_START_URL || `file://${path.join(__dirname, '../dist/index.html')}`;  
  win.loadURL(startUrl);
}

// <--- 3. Agregar el Manejador del Evento (Aquí ocurre la magia)
app.whenReady().then(() => {
  // Escuchamos cuando el frontend pide abrir el diálogo
  ipcMain.handle('dialog:openFile', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openFile'], // Solo archivos
      title: 'Seleccionar Archivo de Referencia',
      filters: [
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    });
    
    if (canceled) {
      return null;
    } else {
      return filePaths[0]; // Devolvemos la ruta absoluta al frontend
    }
  });

  // Manejador de WhatsApp: reutiliza ventana si existe
  ipcMain.handle('whatsapp:open', async (event, url) => {
    if (whatsappWindow && !whatsappWindow.isDestroyed()) {
      // Si la ventana existe, cambiar URL y traer al frente
      whatsappWindow.loadURL(url);
      whatsappWindow.focus();
    } else {
      // Crear nueva ventana de WhatsApp
      whatsappWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        title: 'WhatsApp Web',
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      });
      
      // User-Agent moderno para WhatsApp Web (Chrome 131)
      whatsappWindow.webContents.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      );
      
      whatsappWindow.setMenuBarVisibility(false);
      whatsappWindow.loadURL(url);
      
      // Limpiar referencia cuando se cierra
      whatsappWindow.on('closed', () => {
        whatsappWindow = null;
      });
    }
    return true;
  });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});