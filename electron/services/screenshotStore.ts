import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Screenshot } from '../../src/shared/types.js'
import type { GameLibrary } from './gameLibrary.js'
import type { DataPaths } from './paths.js'
import { gameScreenshotsDir } from './paths.js'
import { JsonFile } from './storage.js'

export class ScreenshotStore {
  private readonly store: JsonFile<Screenshot[]>

  constructor(
    private readonly paths: DataPaths,
    private readonly library: GameLibrary,
  ) {
    this.store = new JsonFile<Screenshot[]>(paths.screenshotsFile, [])
  }

  async list(gameId?: string): Promise<Screenshot[]> {
    const all = await this.store.read()
    const filtered = gameId ? all.filter((shot) => shot.gameId === gameId) : all
    // Newest first.
    return filtered.sort((left, right) => right.capturedAt.localeCompare(left.capturedAt))
  }

  /** Persist a PNG buffer under the game's folder and record it. */
  async save(gameId: string, png: Buffer): Promise<Screenshot> {
    const games = await this.library.getGames()
    const game = games.find((g) => g.id === gameId)
    if (!game) throw new Error('Game not found.')

    const capturedAt = new Date().toISOString()
    const id = `shot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const dir = gameScreenshotsDir(this.paths.dataDir, game.folderName)
    await mkdir(dir, { recursive: true })
    const filePath = path.join(dir, `${id}.png`)
    await writeFile(filePath, png)

    const record: Screenshot = { id, gameId, capturedAt, filePath }
    const existing = await this.store.read()
    await this.store.write([...existing, record])
    return record
  }

  async remove(id: string): Promise<void> {
    const existing = await this.store.read()
    const target = existing.find((shot) => shot.id === id)
    if (!target) return
    await this.store.write(existing.filter((shot) => shot.id !== id))
    await rm(target.filePath, { force: true })
  }

  /** Wipe screenshots index entries for a removed game; the game's folder
   *  is already gone via GameLibrary.removeGame. */
  async removeForGame(gameId: string): Promise<void> {
    const existing = await this.store.read()
    const remaining = existing.filter((shot) => shot.gameId !== gameId)
    if (remaining.length === existing.length) return
    await this.store.write(remaining)
  }
}