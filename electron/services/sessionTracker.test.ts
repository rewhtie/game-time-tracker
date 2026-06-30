import { EventEmitter } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GameLibrary } from './gameLibrary'
import { createDataPaths } from './paths'
import { SessionTracker, type AliveProbe, type ProcessLauncher, type TrackableProcess } from './sessionTracker'

class FakeProcess extends EventEmitter implements TrackableProcess {}

let tempDir: string
let exePath: string
let fakeProcess: FakeProcess
let launcher: ProcessLauncher
let probeState: { alive: boolean }
let probe: AliveProbe

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'gtt-session-'))
  exePath = path.join(tempDir, 'ExampleGame.exe')
  await writeFile(exePath, 'fake exe', 'utf8')
  fakeProcess = new FakeProcess()
  launcher = () => fakeProcess
  probeState = { alive: true }
  probe = async () => probeState.alive
})

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

describe('SessionTracker', () => {
  it('finishes the session once the OS process probe goes from alive to gone', async () => {
    const paths = createDataPaths(tempDir, tempDir)
    const library = new GameLibrary(paths)
    const game = await library.addGameByPath(exePath)
    const tracker = new SessionTracker(paths, library, launcher, {
      aliveProbe: probe,
      pollIntervalMs: 5,
      graceMisses: 100,
    })

    const result = await tracker.launchGame(game.id)

    expect(result.session.status).toBe('running')
    expect(result.game.launchCount).toBe(1)

    // Game is "alive" for one poll, then disappears — the poller should
    // notice and close the session.
    await new Promise((resolve) => setTimeout(resolve, 15))
    probeState.alive = false
    await new Promise((resolve) => setTimeout(resolve, 30))

    const sessions = await tracker.getSessions(game.id)
    expect(sessions[0].status).toBe('finished')
    expect(sessions[0].durationSeconds).toBeGreaterThanOrEqual(0)
    const games = await library.getGames()
    expect(games[0].totalPlaySeconds).toBeGreaterThanOrEqual(0)
    tracker.shutdown()
  })

  it('rejects launching the same game twice while running', async () => {
    const paths = createDataPaths(tempDir, tempDir)
    const library = new GameLibrary(paths)
    const game = await library.addGameByPath(exePath)
    const tracker = new SessionTracker(paths, library, launcher, { aliveProbe: probe, pollIntervalMs: 1000 })

    await tracker.launchGame(game.id)

    await expect(tracker.launchGame(game.id)).rejects.toThrow('This game is already running.')
    tracker.shutdown()
  })

  it('recovers stale running sessions as interrupted', async () => {
    const paths = createDataPaths(tempDir, tempDir)
    const library = new GameLibrary(paths)
    const game = await library.addGameByPath(exePath)
    const tracker = new SessionTracker(paths, library, launcher, { aliveProbe: probe, pollIntervalMs: 1000 })

    await tracker.launchGame(game.id)
    await tracker.recoverInterruptedSessions()

    const sessions = await tracker.getSessions(game.id)
    expect(sessions[0].status).toBe('interrupted')
    tracker.shutdown()
  })

  it('stopGame manually ends the running session for a game', async () => {
    const paths = createDataPaths(tempDir, tempDir)
    const library = new GameLibrary(paths)
    const game = await library.addGameByPath(exePath)
    const tracker = new SessionTracker(paths, library, launcher, { aliveProbe: probe, pollIntervalMs: 1000 })

    await tracker.launchGame(game.id)
    await tracker.stopGame(game.id)

    const sessions = await tracker.getSessions(game.id)
    expect(sessions[0].status).toBe('finished')
    tracker.shutdown()
  })

  it('gives up after grace misses if no process is ever observed alive', async () => {
    probeState.alive = false
    const paths = createDataPaths(tempDir, tempDir)
    const library = new GameLibrary(paths)
    const game = await library.addGameByPath(exePath)
    const tracker = new SessionTracker(paths, library, launcher, {
      aliveProbe: probe,
      pollIntervalMs: 5,
      graceMisses: 2,
    })

    await tracker.launchGame(game.id)
    await new Promise((resolve) => setTimeout(resolve, 40))

    const sessions = await tracker.getSessions(game.id)
    expect(sessions[0].status).toBe('finished')
    tracker.shutdown()
  })
})