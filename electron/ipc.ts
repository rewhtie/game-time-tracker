import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { readFile } from 'node:fs/promises'
import type { GameLibrary } from './services/gameLibrary.js'
import type { Screenshot } from '../src/shared/types.js'
import type { ScreenshotStore } from './services/screenshotStore.js'
import type { SessionTracker } from './services/sessionTracker.js'
import type { SettingsManager } from './services/settings.js'
import { buildStats } from '../src/shared/stats.js'
import type { Game, GameSession, StatsOptions } from '../src/shared/types.js'

interface IpcServices {
  library: GameLibrary
  tracker: SessionTracker
  settings: SettingsManager
  screenshots: ScreenshotStore
  getMainWindow: () => BrowserWindow | null
  applyHotkey: (accelerator: string | null) => boolean
  applyAutoLaunch: (enabled: boolean) => void
  getEffectiveDataDir: () => string
}

export function registerIpc({
  library,
  tracker,
  settings: settingsManager,
  screenshots: screenshotStore,
  getMainWindow,
  applyHotkey,
  applyAutoLaunch,
  getEffectiveDataDir,
}: IpcServices): void {
  ipcMain.handle('game:add-by-path', async (_event, exePath: string) => {
    const game = await library.addGameByPath(exePath)
    await broadcastGamesChanged(getMainWindow, library)
    return decorateGame(game)
  })

  ipcMain.handle('game:select-and-add', async () => {
    const window = getMainWindow()
    const result = await dialog.showOpenDialog(window ?? undefined as unknown as BrowserWindow, {
      title: 'Select game executable',
      properties: ['openFile'],
      filters: [{ name: 'Executable', extensions: ['exe'] }],
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    const game = await library.addGameByPath(result.filePaths[0])
    await broadcastGamesChanged(getMainWindow, library)
    return decorateGame(game)
  })

  ipcMain.handle('game:list', async () => decorateGames(library))

  ipcMain.handle('game:launch', async (_event, gameId: string) => {
    const result = await tracker.launchGame(gameId)
    await broadcastGamesChanged(getMainWindow, library)
    broadcastSessionChanged(getMainWindow, result.session)
    return { game: await decorateGame(result.game), session: result.session }
  })

  ipcMain.handle('game:stop', async (_event, gameId: string) => {
    await tracker.stopGame(gameId)
    await broadcastGamesChanged(getMainWindow, library)
  })

  ipcMain.handle('session:list', async (_event, gameId?: string) => tracker.getSessions(gameId))

  ipcMain.handle('stats:get', async (_event, options: StatsOptions) => {
    const sessions = await tracker.getSessions(options.gameId)
    return buildStats(sessions, options)
  })

  ipcMain.handle('game:remove', async (_event, gameId: string) => {
    await library.removeGame(gameId)
    // Clean up screenshots owned by this game too.
    await screenshotStore.removeForGame(gameId)
    await broadcastGamesChanged(getMainWindow, library)
  })

  ipcMain.handle('game:reveal', async (_event, gameId: string) => {
    const game = (await library.getGames()).find((item) => item.id === gameId)
    if (!game) {
      throw new Error('Game not found.')
    }
    shell.showItemInFolder(game.exePath)
  })

  ipcMain.handle('game:select-cover', async (_event, gameId: string) => {
    const window = getMainWindow()
    const result = await dialog.showOpenDialog(window ?? undefined as unknown as BrowserWindow, {
      title: 'Select cover image',
      properties: ['openFile'],
      filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    await library.setGameCover(gameId, result.filePaths[0])
    await broadcastGamesChanged(getMainWindow, library)
    const refreshed = (await library.getGames()).find((item) => item.id === gameId)
    return refreshed ? decorateGame(refreshed) : null
  })

  ipcMain.handle('game:clear-cover', async (_event, gameId: string) => {
    await library.clearGameCover(gameId)
    await broadcastGamesChanged(getMainWindow, library)
  })

  // --- Settings -----------------------------------------------------------

  ipcMain.handle('settings:get', async () => settingsManager.get())

  ipcMain.handle('settings:effective-data-dir', async () => getEffectiveDataDir())

  ipcMain.handle('settings:select-data-dir', async () => {
    const window = getMainWindow()
    const result = await dialog.showOpenDialog(window ?? undefined as unknown as BrowserWindow, {
      title: 'Choose data folder',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: getEffectiveDataDir(),
    })
    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })

  /**
   * Relaunch the app so a new dataDir takes effect cleanly — easier than
   * tearing down every JsonFile / poller / event subscription mid-flight.
   */
  ipcMain.handle('app:relaunch', () => {
    app.relaunch()
    app.exit(0)
  })

  ipcMain.handle('settings:update', async (_event, partial: Record<string, unknown>) => {
    const next = await settingsManager.update(partial)
    if ('screenshotHotkey' in partial && typeof partial.screenshotHotkey === 'string') {
      const ok = applyHotkey(partial.screenshotHotkey)
      if (!ok) {
        // Restore the previous (working) binding before returning.
        const prev = await settingsManager.get()
        return { settings: prev, hotkeyRejected: true, requiresRestart: false }
      }
    }
    if ('autoLaunch' in partial && typeof partial.autoLaunch === 'boolean') {
      applyAutoLaunch(partial.autoLaunch)
    }
    // dataDir is read once at startup — changing it requires a relaunch so
    // open file handles aren't dangling against the old location.
    const requiresRestart = 'dataDir' in partial && next.dataDir !== getEffectiveDataDir()
    return { settings: next, hotkeyRejected: false, requiresRestart }
  })

  // --- Screenshots --------------------------------------------------------

  ipcMain.handle('screenshots:list', async (_event, gameId?: string) => {
    const shots = await screenshotStore.list(gameId)
    return Promise.all(shots.map(decorateScreenshot))
  })

  ipcMain.handle('screenshots:remove', async (_event, id: string) => {
    await screenshotStore.remove(id)
  })

  // The poller detects the game has exited — push that to the renderer so
  // the UI can flip the "running" badge off and refresh totals/sessions.
  tracker.on('session-finished', (session: GameSession) => {
    void broadcastGamesChanged(getMainWindow, library)
    broadcastSessionChanged(getMainWindow, session)
  })
}

async function broadcastGamesChanged(getMainWindow: () => BrowserWindow | null, library: GameLibrary): Promise<void> {
  const games = await decorateGames(library)
  getMainWindow()?.webContents.send('games:changed', games)
}

function broadcastSessionChanged(getMainWindow: () => BrowserWindow | null, session: unknown): void {
  getMainWindow()?.webContents.send('session:changed', session)
}

async function decorateGames(library: GameLibrary): Promise<Game[]> {
  const games = await library.getGames()
  return Promise.all(games.map(decorateGame))
}

async function decorateGame(game: Game): Promise<Game> {
  const decorated: Game = { ...game }

  if (game.iconPath) {
    try {
      const icon = await readFile(game.iconPath)
      decorated.iconDataUrl = `data:image/png;base64,${icon.toString('base64')}`
    } catch {
      // Icon file missing — surface the game without it rather than failing.
    }
  }

  if (game.coverPath) {
    try {
      const cover = await readFile(game.coverPath)
      const mime = mimeForCover(game.coverPath)
      decorated.coverDataUrl = `data:${mime};base64,${cover.toString('base64')}`
    } catch {
      // Same: cover went missing on disk, don't block rendering.
    }
  }

  return decorated
}

function mimeForCover(filePath: string): string {
  const extension = filePath.slice(filePath.lastIndexOf('.')).toLowerCase()
  if (extension === '.jpg' || extension === '.jpeg') return 'image/jpeg'
  if (extension === '.webp') return 'image/webp'
  return 'image/png'
}

async function decorateScreenshot(screenshot: Screenshot): Promise<Screenshot> {
  try {
    const data = await readFile(screenshot.filePath)
    return { ...screenshot, dataUrl: `data:image/png;base64,${data.toString('base64')}` }
  } catch {
    return screenshot
  }
}