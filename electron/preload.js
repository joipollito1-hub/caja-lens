const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("cajaLens", {
  close: () => ipcRenderer.invoke("window:close"),
  minimize: () => ipcRenderer.invoke("window:minimize"),
  maximize: () => ipcRenderer.invoke("window:maximize"),
  isMaximized: () => ipcRenderer.invoke("window:isMaximized"),
  onWindowMode: (cb) => {
    const handler = (_e, mode) => cb(mode)
    ipcRenderer.on("window:mode", handler)
    return () => ipcRenderer.removeListener("window:mode", handler)
  },
})
