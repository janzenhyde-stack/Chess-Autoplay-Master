const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  setLaunchAtLogin: (on) => ipcRenderer.send('launch-at-login', on === true),
})
