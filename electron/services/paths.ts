import path from 'node:path'

/**
 * Filesystem layout for the app's resources. Everything except settings.json
 * lives under `dataDir`, which the user can relocate from the UI. Each game
 * gets its own folder named after its sanitized exe basename — that's where
 * its icon, cover, and screenshots are kept.
 *
 * Layout:
 *   <dataDir>/
 *     games.json
 *     sessions.json
 *     screenshots.json
 *     <gameFolder>/
 *       icon.png
 *       cover.<ext>
 *       screenshots/
 *         shot_xxx.png
 *
 * `settingsFile` lives in `configDir` (always userData) so we can look up
 * where `dataDir` is on the next launch.
 */
export interface DataPaths {
  configDir: string
  dataDir: string
  settingsFile: string
  gamesFile: string
  sessionsFile: string
  screenshotsFile: string
}

export function createDataPaths(configDir: string, dataDir: string): DataPaths {
  return {
    configDir,
    dataDir,
    settingsFile: path.join(configDir, 'settings.json'),
    gamesFile: path.join(dataDir, 'games.json'),
    sessionsFile: path.join(dataDir, 'sessions.json'),
    screenshotsFile: path.join(dataDir, 'screenshots.json'),
  }
}

export function gameFolder(dataDir: string, folderName: string): string {
  return path.join(dataDir, folderName)
}

export function gameIconPath(dataDir: string, folderName: string): string {
  return path.join(gameFolder(dataDir, folderName), 'icon.png')
}

export function gameCoverPath(dataDir: string, folderName: string, extension: string): string {
  return path.join(gameFolder(dataDir, folderName), `cover${extension}`)
}

export function gameScreenshotsDir(dataDir: string, folderName: string): string {
  return path.join(gameFolder(dataDir, folderName), 'screenshots')
}

/**
 * Turn an exe basename into a directory-safe folder name. Only strip the
 * characters Windows actually forbids in a file/folder name — spaces, dots,
 * dashes are fine and worth preserving (Steam game names are full of them).
 */
export function sanitizeFolderName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = name
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[.\s]+$/, '')
    .trim()
  return cleaned || 'game'
}
