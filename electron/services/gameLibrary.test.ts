import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GameLibrary } from './gameLibrary'
import { createDataPaths } from './paths'

let configDir: string
let dataDir: string
let exePath: string

beforeEach(async () => {
  configDir = await mkdtemp(path.join(os.tmpdir(), 'gtt-cfg-'))
  dataDir = await mkdtemp(path.join(os.tmpdir(), 'gtt-data-'))
  exePath = path.join(configDir, 'ExampleGame.exe')
  await writeFile(exePath, 'fake exe', 'utf8')
})

afterEach(async () => {
  await rm(configDir, { recursive: true, force: true })
  await rm(dataDir, { recursive: true, force: true })
})

const paths = () => createDataPaths(configDir, dataDir)

describe('GameLibrary', () => {
  it('adds an exe using the file name as default name and folder', async () => {
    const library = new GameLibrary(paths())

    const game = await library.addGameByPath(exePath)

    expect(game.name).toBe('ExampleGame')
    expect(game.exePath).toBe(exePath)
    expect(game.folderName).toBe('ExampleGame')
    expect(game.launchCount).toBe(0)
    expect(game.totalPlaySeconds).toBe(0)
    await expect(library.getGames()).resolves.toHaveLength(1)
  })

  it('rejects non-exe files', async () => {
    const library = new GameLibrary(paths())
    const textPath = path.join(configDir, 'notes.txt')
    await writeFile(textPath, 'no', 'utf8')

    await expect(library.addGameByPath(textPath)).rejects.toThrow('Please add a .exe file.')
  })

  it('returns existing game for duplicate exe path', async () => {
    const library = new GameLibrary(paths())

    const first = await library.addGameByPath(exePath)
    const second = await library.addGameByPath(exePath)

    expect(second.id).toBe(first.id)
    await expect(library.getGames()).resolves.toHaveLength(1)
  })

  it('removes game, its sessions, and its folder', async () => {
    const library = new GameLibrary(paths())
    const game = await library.addGameByPath(exePath)
    const folder = path.join(dataDir, game.folderName)

    await library.removeGame(game.id)

    await expect(library.getGames()).resolves.toEqual([])
    await expect(stat(folder)).rejects.toThrow()
  })

  it('puts the cover image into the game folder as cover.<ext>', async () => {
    const library = new GameLibrary(paths())
    const game = await library.addGameByPath(exePath)
    const coverSource = path.join(configDir, 'art.png')
    await writeFile(coverSource, 'fake png bytes')

    const updated = await library.setGameCover(game.id, coverSource)

    expect(updated.coverPath).toBe(path.join(dataDir, game.folderName, 'cover.png'))
    const persisted = (await library.getGames())[0]
    expect(persisted.coverPath).toBe(updated.coverPath)
  })

  it('replaces an existing cover (different extension) without leaving the old file behind', async () => {
    const library = new GameLibrary(paths())
    const game = await library.addGameByPath(exePath)
    const pngSource = path.join(configDir, 'art.png')
    const jpgSource = path.join(configDir, 'art.jpg')
    await writeFile(pngSource, 'png')
    await writeFile(jpgSource, 'jpg')

    await library.setGameCover(game.id, pngSource)
    await library.setGameCover(game.id, jpgSource)

    const persisted = (await library.getGames())[0]
    expect(persisted.coverPath).toBe(path.join(dataDir, game.folderName, 'cover.jpg'))
    await expect(stat(path.join(dataDir, game.folderName, 'cover.png'))).rejects.toThrow()
  })

  it('rejects non-image cover files', async () => {
    const library = new GameLibrary(paths())
    const game = await library.addGameByPath(exePath)
    const bogus = path.join(configDir, 'cover.txt')
    await writeFile(bogus, 'not an image')

    await expect(library.setGameCover(game.id, bogus)).rejects.toThrow('PNG, JPG, or WebP')
  })

  it('clears a cover and removes the file on disk', async () => {
    const library = new GameLibrary(paths())
    const game = await library.addGameByPath(exePath)
    const coverSource = path.join(configDir, 'art.png')
    await writeFile(coverSource, 'png')
    await library.setGameCover(game.id, coverSource)

    const cleared = await library.clearGameCover(game.id)

    expect(cleared.coverPath).toBeUndefined()
    await expect(stat(path.join(dataDir, game.folderName, 'cover.png'))).rejects.toThrow()
  })

  it('dedupes folder names when two exes share a basename', async () => {
    const library = new GameLibrary(paths())
    const second = path.join(configDir, 'sub')
    await import('node:fs/promises').then((fs) => fs.mkdir(second, { recursive: true }))
    const sameNameExe = path.join(second, 'ExampleGame.exe')
    await writeFile(sameNameExe, 'fake')

    const a = await library.addGameByPath(exePath)
    const b = await library.addGameByPath(sameNameExe)

    expect(a.folderName).toBe('ExampleGame')
    expect(b.folderName).toBe('ExampleGame-2')
  })
})