const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopBridge', {
  getLicenseStatus: () => ipcRenderer.invoke('txp:get-license-status'),
  enableTransferLock: (pin) => ipcRenderer.invoke('txp:enable-transfer-lock', pin),
  disableTransferLock: (pin) => ipcRenderer.invoke('txp:disable-transfer-lock', pin),
  openWhatsAppWindow: (url) => ipcRenderer.invoke('txp:open-whatsapp-window', url),
});
