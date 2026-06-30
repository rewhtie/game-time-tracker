/// <reference types="vite/client" />

import type {
  AppSettings,
  Game,
  GameSession,
  LaunchResult,
  Screenshot,
  StatsOptions,
  StatsPoint,
} from './shared/types'

interface GameTrackerApi {
  addGameByPath(exePath: string): Promise<Game>
  selectAndAddGame(): Promise<Game | null>
  getGames(): Promise<Game[]>
  launchGame(gameId: string): Promise<LaunchResult>
  stopGame(gameId: string): Promise<void>
  getSessions(gameId?: string): Promise<GameSession[]>
  getStats(options: StatsOptions): Promise<StatsPoint[]>
  removeGame(gameId: string): Promise<void>
  revealGameInExplorer(gameId: string): Promise<void>
  selectCoverForGame(gameId: string): Promise<Game | null>
  clearGameCover(gameId: string): Promise<void>
  getSettings(): Promise<AppSettings>
  updateSettings(partial: Partial<AppSettings>): Promise<{ settings: AppSettings; hotkeyRejected: boolean; requiresRestart: boolean }>
  selectDataDir(): Promise<string | null>
  effectiveDataDir(): Promise<string>
  relaunch(): Promise<void>
  getScreenshots(gameId?: string): Promise<Screenshot[]>
  removeScreenshot(id: string): Promise<void>
  onGamesChanged(callback: (games: Game[]) => void): () => void
  onSessionChanged(callback: (session: GameSession) => void): () => void
  onScreenshotCaptured(callback: (screenshot: Screenshot) => void): () => void
  onScreenshotEvent(callback: (kind: 'no-target' | 'error', payload?: string) => void): () => void
}

declare global {
  interface Window {
    gameTracker: GameTrackerApi
  }
}

export {}