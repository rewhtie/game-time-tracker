import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

export class JsonFile<T> {
  constructor(
    private readonly filePath: string,
    private readonly fallback: T,
  ) {}

  async read(): Promise<T> {
    await mkdir(path.dirname(this.filePath), { recursive: true })

    try {
      const content = await readFile(this.filePath, 'utf8')
      return JSON.parse(content) as T
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        await this.write(this.fallback)
        return structuredClone(this.fallback)
      }

      if (error instanceof SyntaxError) {
        await this.backupCorruptFile()
        await this.write(this.fallback)
        return structuredClone(this.fallback)
      }

      throw error
    }
  }

  async write(value: T): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true })
    await writeFile(this.filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  }

  private async backupCorruptFile(): Promise<void> {
    const parsed = path.parse(this.filePath)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backupPath = path.join(parsed.dir, `${parsed.name}.corrupt.${stamp}${parsed.ext}`)
    await rename(this.filePath, backupPath)
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}