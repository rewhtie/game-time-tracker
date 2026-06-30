import { app, BrowserWindow, desktopCapturer, dialog, globalShortcut, Menu, nativeImage, screen, Tray } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerIpc } from './ipc.js'
import { GameLibrary } from './services/gameLibrary.js'
import { createDataPaths } from './services/paths.js'
import { ScreenshotStore } from './services/screenshotStore.js'
import { SessionTracker } from './services/sessionTracker.js'
import { SettingsManager, resolveDataDir } from './services/settings.js'
import { JsonFile } from './services/storage.js'
import type { AppSettings } from '../src/shared/types.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let allowQuit = false
let currentHotkey: string | null = null

const userData = app.getPath('userData')
const configDir = userData

// All these are wired up in app.whenReady(); declared with `!` since we
// initialize them before any callback can touch them.
let paths!: ReturnType<typeof createDataPaths>
let library!: GameLibrary
let tracker!: SessionTracker
let settings!: SettingsManager
let screenshots!: ScreenshotStore

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload-cjs', 'electron', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.on('close', (event) => {
    if (!allowQuit) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  const devServerUrl = process.env.VITE_DEV_SERVER_URL
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'))
  }
}

function createTray() {
  const icon = nativeImage.createEmpty()
  tray = new Tray(icon)
  tray.setToolTip('Game Time Tracker')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Show Window',
        click: () => mainWindow?.show(),
      },
      {
        label: 'Quit',
        click: () => {
          void requestQuit()
        },
      },
    ]),
  )
  tray.on('double-click', () => mainWindow?.show())
}

async function requestQuit() {
  if (await tracker.hasRunningSessions()) {
    const result = await dialog.showMessageBox(mainWindow ?? undefined as unknown as BrowserWindow, {
      type: 'warning',
      buttons: ['Cancel', 'Quit'],
      defaultId: 0,
      cancelId: 0,
      title: 'Game is still running',
      message: 'A game is still being tracked. Quitting will mark the current session as interrupted.',
    })

    if (result.response !== 1) {
      return
    }

    await tracker.interruptRunningSessions()
  }

  allowQuit = true
  app.quit()
}

async function captureScreenshot(): Promise<Buffer | null> {
  const primary = screen.getPrimaryDisplay()
  const { width, height } = primary.size
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width, height },
  })
  const source = sources.find((src) => src.display_id === String(primary.id)) ?? sources[0]
  if (!source) return null
  return source.thumbnail.toPNG()
}

async function onScreenshotHotkey() {
  console.log('[hotkey] screenshot triggered')
  try {
    const sessions = await tracker.getSessions()
    const running = sessions.filter((session) => session.status === 'running')
    console.log(`[hotkey] running sessions: ${running.length}`)
    if (running.length === 0) {
      mainWindow?.webContents.send('screenshot:no-target')
      return
    }
    const target = running.sort((left, right) => right.startedAt.localeCompare(left.startedAt))[0]
    console.log(`[hotkey] capturing for gameId=${target.gameId}`)
    const png = await captureScreenshot()
    if (!png) {
      console.log('[hotkey] capture returned null')
      return
    }
    const record = await screenshots.save(target.gameId, png)
    console.log(`[hotkey] saved screenshot ${record.id} -> ${record.filePath}`)
    mainWindow?.webContents.send('screenshot:captured', record)
  } catch (error) {
    console.error('[hotkey] capture failed:', error)
    mainWindow?.webContents.send('screenshot:error', error instanceof Error ? error.message : String(error))
  }
}

function applyHotkey(accelerator: string | null): boolean {
  if (currentHotkey) {
    globalShortcut.unregister(currentHotkey)
    currentHotkey = null
  }
  if (!accelerator) return true

  try {
    const ok = globalShortcut.register(accelerator, () => {
      void onScreenshotHotkey()
    })
    console.log(`[hotkey] register('${accelerator}') -> ${ok}`)
    if (!ok) return false
    currentHotkey = accelerator
    return true
  } catch (error) {
    console.error(`[hotkey] register('${accelerator}') threw:`, error)
    return false
  }
}

function applyAutoLaunch(enabled: boolean): void {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: enabled })
}

/**
 * If the old userData layout (icons/ covers/ screenshots/ at top level)
 * still exists and the new dataDir is empty, move everything into the
 * new layout. Once-per-install operation.
 */
async function migrateLegacyDataIfNeeded(): Promise<void> {
  const oldLayout = {
    gamesFile: path.join(userData, 'games.json'),
    sessionsFile: path.join(userData, 'sessions.json'),
    screenshotsFile: path.join(userData, 'screenshots.json'),
    iconsDir: path.join(userData, 'icons'),
    coversDir: path.join(userData, 'covers'),
    screenshotsDir: path.join(userData, 'screenshots'),
  }
  // Only migrate if the old games.json exists AND it's distinct from the new one.
  if (oldLayout.gamesFile === paths.gamesFile) return
  try {
    const oldGames = await new JsonFile(oldLayout.gamesFile, []).read()
    if (!Array.isArray(oldGames) || oldGames.length === 0) return
  } catch {
    return
  }
  console.log('[migrate] importing legacy layout into', paths.dataDir)
  await library.migrateFrom(oldLayout)
  console.log('[migrate] done')
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)

  // Read settings from configDir first so we know where dataDir lives.
  const bootstrapPaths = createDataPaths(configDir, configDir)
  const tempSettings = new SettingsManager(bootstrapPaths, userData)
  const initial = await tempSettings.get()
  const effectiveDataDir = resolveDataDir(userData, initial.dataDir)
  console.log(`[startup] dataDir=${effectiveDataDir}`)

  paths = createDataPaths(configDir, effectiveDataDir)
  settings = new SettingsManager(paths, userData)
  library = new GameLibrary(paths, (exePath) => app.getFileIcon(exePath, { size: 'normal' }))
  tracker = new SessionTracker(paths, library)
  screenshots = new ScreenshotStore(paths, library)

  await migrateLegacyDataIfNeeded()
  await tracker.recoverInterruptedSessions()

  console.log(`[startup] settings: autoLaunch=${initial.autoLaunch} hotkey='${initial.screenshotHotkey}'`)
  applyAutoLaunch(initial.autoLaunch)
  if (!applyHotkey(initial.screenshotHotkey)) {
    console.warn(`[startup] hotkey '${initial.screenshotHotkey}' rejected; falling back to Alt+F12`)
    if (applyHotkey('Alt+F12')) {
      await settings.update({ screenshotHotkey: 'Alt+F12' })
    }
  }

  registerIpc({
    library,
    tracker,
    settings,
    screenshots,
    getMainWindow: () => mainWindow,
    applyHotkey,
    applyAutoLaunch,
    getEffectiveDataDir: () => paths.dataDir,
  })
  createWindow()
  createTray()
})

app.on('window-all-closed', () => {
  if (process.platform === 'darwin') {
    return
  }
})

app.on('before-quit', (event) => {
  if (!allowQuit) {
    event.preventDefault()
    void requestQuit()
  }
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  } else {
    mainWindow?.show()
  }
})

// Re-export AppSettings just so TS doesn't elide the import; not used at runtime.
export type { AppSettings }