const { app, BrowserWindow, ipcMain, net, protocol, session, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const ROOT = path.join(__dirname, '..', 'dist')
const HOME = 'app://chess/index.html'

// The page is served from app:// because workers and WebAssembly don't load from file://.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
])

if (process.env.CAM_USER_DATA) app.setPath('userData', process.env.CAM_USER_DATA)

let window = null

function open() {
  window = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 420,
    minHeight: 640,
    show: false,
    backgroundColor: '#0e0f11',
    autoHideMenuBar: true,
    icon: path.join(ROOT, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Keeps playing at full speed while the window is in the background.
      backgroundThrottling: false,
    },
  })
  window.removeMenu()
  window.once('ready-to-show', () => window.show())
  // Links open in the normal browser. The window itself never leaves the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://chess/')) event.preventDefault()
  })
  window.loadURL(HOME)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!window) return
    if (window.isMinimized()) window.restore()
    window.focus()
  })

  app.whenReady().then(() => {
    protocol.handle('app', (request) => {
      const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(request.url).pathname)))
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 })
      return net.fetch(pathToFileURL(file).toString())
    })
    // The only permission the app uses is keeping the screen on.
    session.defaultSession.setPermissionRequestHandler((_contents, permission, allow) => allow(permission === 'screen-wake-lock'))
    ipcMain.on('launch-at-login', (_event, on) => {
      if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on === true })
    })
    open()
  })

  app.on('window-all-closed', () => app.quit())
}
