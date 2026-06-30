export type SessionStatus = 'running' | 'finished' | 'interrupted'

export interface Game {
  id: string
  name: string
  exePath: string
  /**
   * Folder name under `dataDir`, derived from the exe's basename (sanitized,
   * deduped). All per-game files — icon, cover, screenshots — live here.
   */
  folderName: string
  iconPath?: string
  iconDataUrl?: string
  coverPath?: string
  coverDataUrl?: string
  addedAt: string
  lastPlayedAt?: string
  launchCount: number
  totalPlaySeconds: number
}

export interface GameSession {
  id: string
  gameId: string
  startedAt: string
  endedAt?: string
  durationSeconds?: number
  status: SessionStatus
}

export type StatsRange = 'day' | 'week' | 'month'

export interface StatsOptions {
  range: StatsRange
  gameId?: string
}

export interface StatsPoint {
  label: string
  totalSeconds: number
}

export interface LaunchResult {
  game: Game
  session: GameSession
}

export interface AppSettings {
  autoLaunch: boolean
  /** Accelerator string accepted by Electron's globalShortcut.register */
  screenshotHotkey: string
  /**
   * Where the app stores all data (games.json, sessions.json, screenshots,
   * covers, icons). Null means "use the default" — under the install dir
   * in production, under userData in dev.
   */
  dataDir: string | null
}

export interface Screenshot {
  id: string
  gameId: string
  capturedAt: string
  filePath: string
  /** Embedded data URL for the renderer; main process fills this in on read. */
  dataUrl?: string
}
