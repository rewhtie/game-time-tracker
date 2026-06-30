#!/usr/bin/env node
// Copy the NSIS installer from electron-builder's tmp output back into the
// project's ./release/ folder so the user finds it where they expect.
// Keeping the actual build output on C:\ (off the project drive) avoids the
// Windows EPERM rename race documented in electron-builder.config.cjs.
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const projectRoot = path.dirname(path.dirname(__filename))

// Must mirror `directories.output` in electron-builder.config.cjs.
const sourceDir = 'C:/Users/admin/AppData/Local/Temp/gtt-release'
const targetDir = path.join(projectRoot, 'release')

async function main() {
  await mkdir(targetDir, { recursive: true })
  const entries = await readdir(sourceDir)
  let copied = 0
  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry)
    const info = await stat(sourcePath).catch(() => null)
    if (!info || !info.isFile()) continue
    // Skip helper files; the user wants the installer + its blockmap.
    if (entry.endsWith('.yml') || entry === 'builder-debug.yml') continue
    const targetPath = path.join(targetDir, entry)
    await copyFile(sourcePath, targetPath)
    copied++
    console.log(`copied ${entry} -> release/`)
  }
  if (copied === 0) {
    console.error(`No installer files found in ${sourceDir}`)
    process.exit(1)
  }
  console.log(`\nInstaller ready under: ${targetDir}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
