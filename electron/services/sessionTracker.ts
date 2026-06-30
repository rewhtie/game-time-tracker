import { spawn, execFile } from 'node:child_process'
import path from 'node:path'
import { stat } from 'node:fs/promises'
import { EventEmitter } from 'node:events'
import type { Game, GameSession, LaunchResult } from '../../src/shared/types.js'
import { JsonFile } from './storage.js'
import type { DataPaths } from './paths.js'
import type { GameLibrary } from './gameLibrary.js'

export interface TrackableProcess extends EventEmitter {
  once(event: 'exit', listener: () => void): this
  once(event: 'error', listener: (error: Error) => void): this
  unref?(): void
}

export type ProcessLauncher = (exePath: string) => TrackableProcess

/**
 * Probe whether a process with this exe basename is alive. We can't rely on
 * the spawned child's lifetime — many Windows games (and most launchers) fork
 * a long-lived process and the spawned exe exits within seconds, so we'd see
 * a 5-second "session" for a 2-hour play. Polling the OS process table by
 * image name is the only reliable signal short of full Win32 instrumentation.
 *
 * Returns true if any running process matches `imageName` (case-insensitive).
 * Errors fall through as "alive" — we'd rather over-count than truncate a
 * session because tasklist hiccupped.
 */
export type AliveProbe = (imageName: string) => Promise<boolean>

const defaultAliveProbe: AliveProbe = (imageName) => {
  return new Promise((resolve) => {
    execFile(
      'tasklist',
      ['/FI', `IMAGENAME eq ${imageName}`, '/NH', '/FO', 'CSV'],
      { windowsHide: true },
      (error, stdout) => {
        if (error) {
          resolve(true)
          return
        }
        const lower = imageName.toLowerCase()
        resolve(stdout.toLowerCase().includes(lower))
      },
    )
  })
}

const defaultLauncher: ProcessLauncher = (exePath) => {
  // Launch the game detached so it survives independently of Electron, and
  // run from the executable's own directory — most Windows games look for
  // their assets via relative paths from cwd and will crash otherwise.
  const child = spawn(exePath, [], {
    cwd: path.dirname(exePath),
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  })
  child.unref()
  return child
}

export class SessionTracker extends EventEmitter {
  private readonly sessions: JsonFile<GameSession[]>
  private readonly runningSessionIds = new Set<string>()
  private readonly pollers = new Map<string, NodeJS.Timeout>()
  private readonly aliveProbe: AliveProbe
  private readonly pollIntervalMs: number
  private readonly graceMisses: number

  constructor(
    paths: DataPaths,
    private readonly library: GameLibrary,
    private readonly launcher: ProcessLauncher = defaultLauncher,
    options: { aliveProbe?: AliveProbe; pollIntervalMs?: number; graceMisses?: number } = {},
  ) {
    super()
    this.sessions = new JsonFile<GameSession[]>(paths.sessionsFile, [])
    this.aliveProbe = options.aliveProbe ?? defaultAliveProbe
    this.pollIntervalMs = options.pollIntervalMs ?? 5000
    // ~30s grace by default — if the launcher exe exits immediately but we
    // never detect a successor process under the same image name, give up
    // and mark finished rather than leaving the session stuck.
    this.graceMisses = options.graceMisses ?? 6
  }

  async getSessions(gameId?: string): Promise<GameSession[]> {
    const sessions = await this.sessions.read()
    const filtered = gameId ? sessions.filter((session) => session.gameId === gameId) : sessions
    return filtered.sort((left, right) => right.startedAt.localeCompare(left.startedAt))
  }

  async launchGame(gameId: string): Promise<LaunchResult> {
    const games = await this.library.getGames()
    const game = games.find((item) => item.id === gameId)
    if (!game) {
      throw new Error('Game not found.')
    }

    await assertExecutableExists(game.exePath)

    const sessions = await this.sessions.read()
    if (sessions.some((session) => session.gameId === gameId && session.status === 'running')) {
      throw new Error('This game is already running.')
    }

    const startedAt = new Date().toISOString()
    const session: GameSession = {
      id: createId('session'),
      gameId,
      startedAt,
      status: 'running',
    }

    let child: TrackableProcess
    try {
      child = this.launcher(game.exePath)
    } catch (error) {
      throw new Error(`Launch failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }

    // The spawned process itself is unreliable as a lifetime signal: many
    // games (and most launchers) hand off to a longer-lived process and the
    // original exe exits within seconds. We register listeners only so an
    // immediate spawn error is noticed; actual end-of-play is detected by
    // polling the OS process table.
    this.runningSessionIds.add(session.id)
    child.once('error', () => {
      void this.finishSession(session.id, 'interrupted')
    })

    await this.sessions.write([...sessions, session])

    const updatedGame: Game = {
      ...game,
      launchCount: game.launchCount + 1,
      lastPlayedAt: startedAt,
    }
    await this.library.saveGames(games.map((item) => (item.id === gameId ? updatedGame : item)))

    this.startPolling(session.id, path.basename(game.exePath))

    return { game: updatedGame, session }
  }

  /**
   * Manually end the active session for a game. Doesn't kill the game process
   * itself — we likely don't have a reliable PID anyway. The user is telling
   * us "stop counting time", and the next launch resets the clock cleanly.
   */
  async stopGame(gameId: string): Promise<void> {
    const sessions = await this.sessions.read()
    const session = sessions.find((item) => item.gameId === gameId && item.status === 'running')
    if (!session) {
      return
    }
    await this.finishSession(session.id, 'finished')
  }

  async recoverInterruptedSessions(): Promise<void> {
    const sessions = await this.sessions.read()
    const running = sessions.filter((session) => session.status === 'running')

    for (const session of running) {
      await this.finishSession(session.id, 'interrupted')
    }
  }

  async interruptRunningSessions(): Promise<void> {
    const sessions = await this.sessions.read()
    const running = sessions.filter((session) => session.status === 'running')

    for (const session of running) {
      await this.finishSession(session.id, 'interrupted')
    }
  }

  async hasRunningSessions(): Promise<boolean> {
    const sessions = await this.sessions.read()
    return sessions.some((session) => session.status === 'running')
  }

  shutdown(): void {
    for (const timer of this.pollers.values()) {
      clearInterval(timer)
    }
    this.pollers.clear()
  }

  private startPolling(sessionId: string, imageName: string): void {
    let everAlive = false
    let missesFromStart = 0

    const timer = setInterval(async () => {
      let alive: boolean
      try {
        alive = await this.aliveProbe(imageName)
      } catch {
        // Errors fall through as "alive" — better to over-count than to
        // truncate a real session because the probe hiccupped.
        return
      }

      if (alive) {
        everAlive = true
        missesFromStart = 0
        return
      }

      if (everAlive) {
        this.clearPoller(sessionId)
        await this.finishSession(sessionId, 'finished')
        return
      }

      missesFromStart++
      if (missesFromStart >= this.graceMisses) {
        this.clearPoller(sessionId)
        await this.finishSession(sessionId, 'finished')
      }
    }, this.pollIntervalMs)

    // Don't keep the event loop alive just for the poller — Electron should
    // be free to quit even while a poll is "scheduled."
    timer.unref?.()
    this.pollers.set(sessionId, timer)
  }

  private clearPoller(sessionId: string): void {
    const timer = this.pollers.get(sessionId)
    if (timer) {
      clearInterval(timer)
      this.pollers.delete(sessionId)
    }
  }

  private async finishSession(sessionId: string, status: 'finished' | 'interrupted'): Promise<void> {
    this.clearPoller(sessionId)
    const endedAt = new Date().toISOString()
    const sessions = await this.sessions.read()
    const session = sessions.find((item) => item.id === sessionId)

    if (!session || session.status !== 'running') {
      return
    }

    const durationSeconds = Math.max(0, Math.floor((new Date(endedAt).getTime() - new Date(session.startedAt).getTime()) / 1000))
    const finishedSession: GameSession = {
      ...session,
      endedAt,
      durationSeconds,
      status,
    }

    await this.sessions.write(sessions.map((item) => (item.id === sessionId ? finishedSession : item)))
    this.runningSessionIds.delete(sessionId)

    const games = await this.library.getGames()
    await this.library.saveGames(
      games.map((game) => {
        if (game.id !== session.gameId) {
          return game
        }

        return {
          ...game,
          totalPlaySeconds: game.totalPlaySeconds + durationSeconds,
        }
      }),
    )

    this.emit('session-finished', finishedSession)
  }
}

async function assertExecutableExists(filePath: string): Promise<void> {
  try {
    const result = await stat(filePath)
    if (!result.isFile()) {
      throw new Error('File not found. It may have been moved or deleted.')
    }
  } catch {
    throw new Error('File not found. It may have been moved or deleted.')
  }
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}