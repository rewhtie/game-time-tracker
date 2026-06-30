import { copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { NativeImage } from 'electron'
import type { Game, GameSession } from '../../src/shared/types.js'
import { JsonFile } from './storage.js'
import {
  type DataPaths,
  gameCoverPath,
  gameFolder,
  gameIconPath,
  gameScreenshotsDir,
  sanitizeFolderName,
} from './paths.js'

export type IconReader = (exePath: string) => Promise<NativeImage>

const COVER_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp'])

export class GameLibrary {
  private readonly games: JsonFile<Game[]>
  private readonly sessions: JsonFile<GameSession[]>

  constructor(
    private readonly paths: DataPaths,
    private readonly iconReader?: IconReader,
  ) {
    this.games = new JsonFile<Game[]>(paths.gamesFile, [])
    this.sessions = new JsonFile<GameSession[]>(paths.sessionsFile, [])
  }

  async getGames(): Promise<Game[]> {
    return this.games.read()
  }

  async addGameByPath(exePath: string): Promise<Game> {
    if (path.extname(exePath).toLowerCase() !== '.exe') {
      throw new Error('Please add a .exe file.')
    }

    await assertFileExists(exePath)

    const games = await this.games.read()
    const existing = games.find((game) => normalizePath(game.exePath) === normalizePath(exePath))
    if (existing) {
      return existing
    }

    const id = createId('game')
    const folderName = this.uniqueFolderName(exePath, games)
    const iconPath = gameIconPath(this.paths.dataDir, folderName)
    const game: Game = {
      id,
      name: path.basename(exePath, path.extname(exePath)),
      exePath,
      folderName,
      iconPath,
      addedAt: new Date().toISOString(),
      launchCount: 0,
      totalPlaySeconds: 0,
    }

    await this.trySaveIcon(exePath, iconPath)
    await this.games.write([...games, game])
    return game
  }

  async removeGame(gameId: string): Promise<void> {
    const games = await this.games.read()
    const game = games.find((item) => item.id === gameId)
    await this.games.write(games.filter((item) => item.id !== gameId))

    const sessions = await this.sessions.read()
    await this.sessions.write(sessions.filter((session) => session.gameId !== gameId))

    // Wipe the entire game folder — icon, cover, screenshots, all gone.
    if (game?.folderName) {
      await rm(gameFolder(this.paths.dataDir, game.folderName), { recursive: true, force: true })
    }
  }

  async saveGames(games: Game[]): Promise<void> {
    await this.games.write(games)
  }

  /**
   * Copy a user-chosen image into the game's folder as cover.<ext>.
   */
  async setGameCover(gameId: string, sourcePath: string): Promise<Game> {
    const extension = path.extname(sourcePath).toLowerCase()
    if (!COVER_EXTENSIONS.has(extension)) {
      throw new Error('Cover must be a PNG, JPG, or WebP image.')
    }

    await assertFileExists(sourcePath)

    const games = await this.games.read()
    const game = games.find((item) => item.id === gameId)
    if (!game) {
      throw new Error('Game not found.')
    }

    const destination = gameCoverPath(this.paths.dataDir, game.folderName, extension)
    await mkdir(gameFolder(this.paths.dataDir, game.folderName), { recursive: true })

    // Wipe any prior cover file (extension may differ) before writing.
    if (game.coverPath && game.coverPath !== destination) {
      await rm(game.coverPath, { force: true })
    }
    await copyFile(sourcePath, destination)

    const updated: Game = { ...game, coverPath: destination }
    await this.games.write(games.map((item) => (item.id === gameId ? updated : item)))
    return updated
  }

  async clearGameCover(gameId: string): Promise<Game> {
    const games = await this.games.read()
    const game = games.find((item) => item.id === gameId)
    if (!game) throw new Error('Game not found.')
    if (game.coverPath) {
      await rm(game.coverPath, { force: true })
    }
    const updated: Game = { ...game, coverPath: undefined }
    await this.games.write(games.map((item) => (item.id === gameId ? updated : item)))
    return updated
  }

  /**
   * Derive a folder base from the exe name, then uniquify by appending `-2`,
   * `-3` etc. if any existing game already uses that name.
   */
  private uniqueFolderName(exePath: string, existing: Game[]): string {
    const base = sanitizeFolderName(path.basename(exePath, path.extname(exePath)))
    const used = new Set(existing.map((g) => g.folderName))
    if (!used.has(base)) return base

    let candidate: string
    let idx = 2
    do {
      candidate = `${base}-${idx}`
      idx++
    } while (used.has(candidate))
    return candidate
  }

  private async trySaveIcon(exePath: string, iconPath: string): Promise<void> {
    if (!this.iconReader) {
      return
    }

    try {
      await mkdir(path.dirname(iconPath), { recursive: true })
      const image = await this.iconReader(exePath)
      const png = image.resize({ width: 64, height: 64 }).toPNG()
      await writeFile(iconPath, png)
    } catch {
      await rm(iconPath, { force: true })
    }
  }

  // ——— Migration from old layout (everything under userData) ———
  //
  // The old layout stored icons in a flat `icons/` dir keyed by game.id,
  // covers at arbitrary paths, and screenshots under `screenshots/<gameId>/`.
  // We migrate each game's assets into its named folder, update paths in the
  // Game records, and move the index files. Departure from the old layout is
  // one-shot and irreversible.

  async migrateFrom(oldPaths: {
    gamesFile: string
    sessionsFile: string
    screenshotsFile: string
    iconsDir: string
    coversDir: string
    screenshotsDir: string
  }): Promise<void> {
    const oldGames = await new JsonFile<Game[]>(oldPaths.gamesFile, []).read()
    if (oldGames.length === 0) return

    const oldSessions = await new JsonFile<GameSession[]>(oldPaths.sessionsFile, []).read()

    // Collect screenshots from the old index (if any).
    const oldScreenshotsIndex = oldPaths.screenshotsFile
      ? await new JsonFile<{ id: string; gameId: string; capturedAt: string; filePath: string }[]>(
          oldPaths.screenshotsFile,
          [],
        ).read()
      : []

    // Assign folder names, deduping against other games.
    const usedNames = new Set<string>()
    const getFolderName = (exePath: string): string => {
      const base = sanitizeFolderName(path.basename(exePath, path.extname(exePath)))
      if (!usedNames.has(base)) {
        usedNames.add(base)
        return base
      }
      let idx = 2
      while (usedNames.has(`${base}-${idx}`)) idx++
      usedNames.add(`${base}-${idx}`)
      return `${base}-${idx}`
    }

    const migratedGames: Game[] = []
    for (const game of oldGames) {
      const folderName = getFolderName(game.exePath)
      const gameDir = gameFolder(this.paths.dataDir, folderName)
      await mkdir(gameDir, { recursive: true })

      // Move icon
      const newIconPath = gameIconPath(this.paths.dataDir, folderName)
      if (game.iconPath) {
        await tryMove(game.iconPath, newIconPath)
      }

      // Move cover
      const newCoverPath = game.coverPath
        ? gameCoverPath(this.paths.dataDir, folderName, path.extname(game.coverPath))
        : undefined
      if (game.coverPath && newCoverPath) {
        await tryMove(game.coverPath, newCoverPath)
      }

      // Move screenshots
      const newScreenshotsDir = gameScreenshotsDir(this.paths.dataDir, folderName)
      for (const shot of oldScreenshotsIndex.filter((s) => s.gameId === game.id)) {
        const filename = path.basename(shot.filePath)
        const dest = path.join(newScreenshotsDir, filename)
        await tryMove(shot.filePath, dest)
      }

      migratedGames.push({
        ...game,
        folderName,
        iconPath: await exists(newIconPath) ? newIconPath : undefined,
        coverPath: newCoverPath && (await exists(newCoverPath)) ? newCoverPath : undefined,
      })
    }

    await this.games.write(migratedGames)
    await this.sessions.write(oldSessions)

    // Rebuild screenshots index from the new locations.
    const migratedShots: { id: string; gameId: string; capturedAt: string; filePath: string }[] = []
    for (const shot of oldScreenshotsIndex) {
      const game = migratedGames.find((g) => g.id === shot.gameId)
      if (!game) continue
      const filename = path.basename(shot.filePath)
      const newPath = path.join(gameScreenshotsDir(this.paths.dataDir, game.folderName), filename)
      if (await exists(newPath)) {
        migratedShots.push({ ...shot, filePath: newPath })
      }
    }
    await new JsonFile<object>(this.paths.screenshotsFile, []).write(migratedShots as unknown as object[])

    // Remove old artifacts now that everything is safe under dataDir.
    await rm(oldPaths.iconsDir, { recursive: true, force: true })
    await rm(oldPaths.coversDir, { recursive: true, force: true })
    await rm(oldPaths.screenshotsDir, { recursive: true, force: true })
  }
}

async function assertFileExists(filePath: string): Promise<void> {
  try {
    const result = await stat(filePath)
    if (!result.isFile()) {
      throw new Error('File not found. It may have been moved or deleted.')
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'File not found. It may have been moved or deleted.') {
      throw error
    }
    throw new Error('File not found. It may have been moved or deleted.')
  }
}

async function tryMove(src: string, dest: string): Promise<void> {
  try {
    await mkdir(path.dirname(dest), { recursive: true })
    await copyFile(src, dest)
    await rm(src, { force: true })
  } catch {
    // File didn't exist at src — nothing to migrate.
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath)
    return true
  } catch {
    return false
  }
}

function normalizePath(filePath: string): string {
  return path.resolve(filePath).toLowerCase()
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}