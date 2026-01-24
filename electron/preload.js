const { contextBridge, ipcRenderer } = require('electron');

// Exponemos una API segura al Frontend (React)
contextBridge.exposeInMainWorld('electronAPI', {
    seleccionarArchivo: () => ipcRenderer.invoke('dialog:openFile'),
    abrirWhatsApp: (url) => ipcRenderer.invoke('whatsapp:open', url)
});