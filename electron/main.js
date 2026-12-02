const { app, BrowserWindow, shell, ipcMain, nativeTheme, dialog } = require("electron")
const path = require("path")
const fs = require("fs")
const crypto = require("crypto")
const { spawn } = require("child_process")
const http = require("http")

let autoUpdater = null
try {
  autoUpdater = require("electron-updater").autoUpdater
} catch {
  autoUpdater = null
}

let mainWindow
let currentWindowMode = "login"
let serverProcess
const PORT = 3210

function isDev() {
  return !app.isPackaged
}

function getDataDir() {
  const dir = path.join(app.getPath("userData"), "data")
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function getOrCreateJwtSecret(dataDir) {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    return process.env.JWT_SECRET
  }
  const secretFile = path.join(dataDir, "jwt.secret")
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, "utf8").trim()
      if (existing.length >= 32) return existing
    }
    const generated = crypto.randomBytes(32).toString("hex")
    fs.writeFileSync(secretFile, generated, { encoding: "utf8", mode: 0o600 })
    return generated
  } catch (e) {
    console.error("No se pudo persistir jwt.secret, usando secreto en memoria", e)
    return crypto.randomBytes(32).toString("hex")
  }
}

function loadDataEnv(dataDir) {
  const envFile = path.join(dataDir, "sync.env")
  try {
    if (!fs.existsSync(envFile)) return
    const lines = fs.readFileSync(envFile, "utf8").split(/\r?\n/)
    for (const raw of lines) {
      const line = raw.trim()
      if (!line || line.startsWith("#")) continue
      const eq = line.indexOf("=")
      if (eq <= 0) continue
      const k = line.slice(0, eq).trim()
      const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "")
      if (k && !(k in process.env)) process.env[k] = v
    }
  } catch (e) {
    console.error("No se pudo leer sync.env", e)
  }
}

function ensureEnv() {
  const dataDir = getDataDir()
  loadDataEnv(dataDir)
  const dbFile = path.join(dataDir, "caja-lens.db")
  ensureDb(dbFile)
  const dbPath = dbFile.replace(/\\/g, "/")
  process.env.DATABASE_URL = process.env.DATABASE_URL || `file:${dbPath}`
  process.env.JWT_SECRET = getOrCreateJwtSecret(dataDir)
  process.env.TZ = process.env.TZ || "America/Lima"
  process.env.DEFAULT_CURRENCY_SYMBOL = process.env.DEFAULT_CURRENCY_SYMBOL || "S/"
  process.env.PORT = String(PORT)
  process.env.HOSTNAME = "127.0.0.1"
}

function ensureDb(dbFile) {
  try {
    const exists = fs.existsSync(dbFile)
    const size = exists ? fs.statSync(dbFile).size : 0
    if (exists && size > 0) return
    const candidates = [
      path.join(process.resourcesPath, "app", "prisma", "dev.db"),
      path.join(process.resourcesPath, "app", "prisma", "template.db"),
      path.join(process.resourcesPath, "app.asar.unpacked", "prisma", "dev.db"),
      path.join(__dirname, "..", "prisma", "dev.db"),
    ]
    for (const src of candidates) {
      if (fs.existsSync(src) && fs.statSync(src).size > 0) {
        fs.copyFileSync(src, dbFile)
        return
      }
    }
    fs.writeFileSync(dbFile, "")
  } catch (e) {
    console.error("ensureDb failed", e)
  }
}

function waitForServer(url, timeout = 30000) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const tick = () => {
      http.get(url, (res) => { res.resume(); resolve() }).on("error", () => {
        if (Date.now() - start > timeout) return reject(new Error("Servidor no arrancó a tiempo"))
        setTimeout(tick, 500)
      })
    }
    tick()
  })
}

async function runPrismaDeploy() {
  const root = isDev() ? path.join(__dirname, "..") : path.join(process.resourcesPath, "app")
  const prismaBin = path.join(root, "node_modules", "prisma", "build", "index.js")
  const schema = path.join(root, "prisma", "schema.prisma")
  if (!fs.existsSync(prismaBin) || !fs.existsSync(schema)) return
  await new Promise((resolve) => {
    const child = spawn(process.execPath, [prismaBin, "db", "push", "--schema", schema, "--skip-generate"], {
      cwd: root,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      stdio: "pipe",
      windowsHide: true,
    })
    child.on("close", () => resolve())
    child.on("error", () => resolve())
  })
}

async function startServer() {
  if (isDev()) return
  const root = path.join(process.resourcesPath, "app")
  const standaloneServer = path.join(root, ".next", "standalone", "server.js")
  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next")

  await runPrismaDeploy()

  const cmd = fs.existsSync(standaloneServer) ? standaloneServer : nextBin
  const args = fs.existsSync(standaloneServer) ? [] : ["start", "-p", String(PORT)]
  const cwd = fs.existsSync(standaloneServer) ? path.join(root, ".next", "standalone") : root

  serverProcess = spawn(process.execPath, [cmd, ...args], {
    cwd,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: "pipe",
    windowsHide: true,
  })
  serverProcess.stdout.on("data", (d) => console.log(`[next] ${d}`))
  serverProcess.stderr.on("data", (d) => console.error(`[next] ${d}`))
  serverProcess.on("close", (code) => console.log(`[next] exited ${code}`))
}

function isLoginUrl(url = "") {
  try {
    const u = new URL(url)
    return u.pathname === "/login" || u.pathname === "/"
  } catch { return false }
}

function applyLoginWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  currentWindowMode = "login"
  if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false)
  if (mainWindow.isMaximized()) mainWindow.unmaximize()
  mainWindow.setHasShadow(false)
  mainWindow.setMinimumSize(400, 530)
  mainWindow.setSize(400, 530)
  mainWindow.setResizable(false)
  mainWindow.setMaximizable(false)
  mainWindow.setFullScreenable(false)
  mainWindow.center()
  mainWindow.setBackgroundColor("#00000000")
  mainWindow.webContents.send("window:mode", "login")
}

function applyMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (currentWindowMode === "main") return
  currentWindowMode = "main"
  mainWindow.setHasShadow(true)
  mainWindow.setResizable(true)
  mainWindow.setMaximizable(true)
  mainWindow.setFullScreenable(true)
  mainWindow.setMinimumSize(1120, 700)
  if (!mainWindow.isMaximized() && !mainWindow.isFullScreen()) {
    mainWindow.setSize(1360, 840)
    mainWindow.center()
  }
  mainWindow.setBackgroundColor("#09090B")
  mainWindow.webContents.send("window:mode", "main")
}

async function createWindow() {
  nativeTheme.themeSource = "dark"
  mainWindow = new BrowserWindow({
    width: 400,
    height: 530,
    minWidth: 400,
    minHeight: 530,
    resizable: false,
    maximizable: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    backgroundColor: "#00000000",
    title: "Caja Lens",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js"),
    },
  })

  mainWindow.once("ready-to-show", () => mainWindow.show())

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url)
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        shell.openExternal(url)
      }
    } catch {
      // Ignore invalid external URLs
    }
    return { action: "deny" }
  })

  mainWindow.webContents.on("did-navigate", (_e, url) => {
    if (isLoginUrl(url)) applyLoginWindow()
    else applyMainWindow()
  })
  mainWindow.webContents.on("did-navigate-in-page", (_e, url) => {
    if (isLoginUrl(url)) applyLoginWindow()
    else applyMainWindow()
  })

  ipcMain.handle("window:close", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close()
  })
  ipcMain.handle("window:minimize", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize()
  })
  ipcMain.handle("window:maximize", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle("window:isMaximized", () => {
    return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isMaximized() : false
  })

  const url = `http://127.0.0.1:${PORT}`
  if (isDev()) {
    await mainWindow.loadURL("http://localhost:3000/login")
  } else {
    await startServer()
    await waitForServer(url)
    await mainWindow.loadURL(`${url}/login`)
  }
}

function setupAutoUpdater() {
  if (isDev() || !autoUpdater) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on("error", (err) => {
    console.warn("[updater] error:", err?.message || err)
  })

  autoUpdater.on("update-downloaded", async (info) => {
    try {
      const res = await dialog.showMessageBox(mainWindow || undefined, {
        type: "info",
        title: "Actualización disponible",
        message: `Se descargó Caja Lens v${info?.version || "nueva"}.`,
        detail: "Puedes reiniciar ahora para instalarla. Tus datos, turnos y ventas se mantendrán intactos.",
        buttons: ["Reiniciar y actualizar", "Más tarde"],
        defaultId: 0,
        cancelId: 1,
      })
      if (res.response === 0) {
        autoUpdater.quitAndInstall(false, true)
      }
    } catch (e) {
      console.warn("[updater] dialog error:", e)
    }
  })

  setTimeout(() => {
    autoUpdater.checkForUpdates().catch(() => {})
  }, 6000)

  setInterval(() => {
    autoUpdater.checkForUpdates().catch(() => {})
  }, 4 * 60 * 60 * 1000)
}

app.whenReady().then(async () => {
  ensureEnv()
  await createWindow()
  setupAutoUpdater()
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit() })
app.on("before-quit", () => { if (serverProcess && !serverProcess.killed) serverProcess.kill() })
