import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { JsonFile } from './storage'

interface RecordShape {
  id: string
}

let tempDir: string

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'gtt-storage-'))
})

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

describe('JsonFile', () => {
  it('returns fallback and creates file when missing', async () => {
    const file = new JsonFile<RecordShape[]>(path.join(tempDir, 'items.json'), [])

    await expect(file.read()).resolves.toEqual([])
    await expect(readFile(path.join(tempDir, 'items.json'), 'utf8')).resolves.toBe('[]\n')
  })

  it('writes formatted JSON', async () => {
    const file = new JsonFile<RecordShape[]>(path.join(tempDir, 'items.json'), [])

    await file.write([{ id: 'a' }])

    await expect(readFile(path.join(tempDir, 'items.json'), 'utf8')).resolves.toBe('[\n  {\n    "id": "a"\n  }\n]\n')
  })

  it('backs up corrupt JSON and resets file', async () => {
    const filePath = path.join(tempDir, 'items.json')
    await writeFile(filePath, '{broken', 'utf8')
    const file = new JsonFile<RecordShape[]>(filePath, [])

    await expect(file.read()).resolves.toEqual([])

    const entries = await import('node:fs/promises').then((fs) => fs.readdir(tempDir))
    expect(entries.some((entry) => entry.startsWith('items.corrupt.'))).toBe(true)
    await expect(readFile(filePath, 'utf8')).resolves.toBe('[]\n')
  })
})
