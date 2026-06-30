import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppSettings,
  Game,
  GameSession,
  LaunchResult,
  Screenshot,
  StatsOptions,
  StatsPoint,
} from '../src/shared/types.js'

const gameTracker = {
  addGameByPath: (exePath: string): Promise<Game> => ipcRenderer.invoke('game:add-by-path', exePath),
  selectAndAddGame: (): Promise<Game | null> => ipcRenderer.invoke('game:select-and-add'),
  getGames: (): Promise<Game[]> => ipcRenderer.invoke('game:list'),
  launchGame: (gameId: string): Promise<LaunchResult> => ipcRenderer.invoke('game:launch', gameId),
  stopGame: (gameId: string): Promise<void> => ipcRenderer.invoke('game:stop', gameId),
  getSessions: (gameId?: string): Promise<GameSession[]> => ipcRenderer.invoke('session:list', gameId),
  getStats: (options: StatsOptions): Promise<StatsPoint[]> => ipcRenderer.invoke('stats:get', options),
  removeGame: (gameId: string): Promise<void> => ipcRenderer.invoke('game:remove', gameId),
  revealGameInExplorer: (gameId: string): Promise<void> => ipcRenderer.invoke('game:reveal', gameId),
  selectCoverForGame: (gameId: string): Promise<Game | null> => ipcRenderer.invoke('game:select-cover', gameId),
  clearGameCover: (gameId: string): Promise<void> => ipcRenderer.invoke('game:clear-cover', gameId),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Partial<AppSettings>): Promise<{ settings: AppSettings; hotkeyRejected: boolean; requiresRestart: boolean }> =>
    ipcRenderer.invoke('settings:update', partial),
  selectDataDir: (): Promise<string | null> => ipcRenderer.invoke('settings:select-data-dir'),
  effectiveDataDir: (): Promise<string> => ipcRenderer.invoke('settings:effective-data-dir'),
  relaunch: (): Promise<void> => ipcRenderer.invoke('app:relaunch'),
  getScreenshots: (gameId?: string): Promise<Screenshot[]> => ipcRenderer.invoke('screenshots:list', gameId),
  removeScreenshot: (id: string): Promise<void> => ipcRenderer.invoke('screenshots:remove', id),
  onGamesChanged: (callback: (games: Game[]) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, games: Game[]) => callback(games)
    ipcRenderer.on('games:changed', listener)
    return () => ipcRenderer.removeListener('games:changed', listener)
  },
  onSessionChanged: (callback: (session: GameSession) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, session: GameSession) => callback(session)
    ipcRenderer.on('session:changed', listener)
    return () => ipcRenderer.removeListener('session:changed', listener)
  },
  onScreenshotCaptured: (callback: (screenshot: Screenshot) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, screenshot: Screenshot) => callback(screenshot)
    ipcRenderer.on('screenshot:captured', listener)
    return () => ipcRenderer.removeListener('screenshot:captured', listener)
  },
  onScreenshotEvent: (callback: (kind: 'no-target' | 'error', payload?: string) => void): (() => void) => {
    const noTarget = () => callback('no-target')
    const onError = (_event: Electron.IpcRendererEvent, message: string) => callback('error', message)
    ipcRenderer.on('screenshot:no-target', noTarget)
    ipcRenderer.on('screenshot:error', onError)
    return () => {
      ipcRenderer.removeListener('screenshot:no-target', noTarget)
      ipcRenderer.removeListener('screenshot:error', onError)
    }
  },
}

contextBridge.exposeInMainWorld('gameTracker', gameTracker)