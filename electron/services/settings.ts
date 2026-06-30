import { app } from 'electron'
import path from 'node:path'
import type { AppSettings } from '../../src/shared/types.js'
import type { DataPaths } from './paths.js'
import { JsonFile } from './storage.js'

const DEFAULTS: AppSettings = {
  autoLaunch: false,
  // F12 is claimed by Chromium DevTools and many screen-capture tools on
  // Windows — avoid it as default. Alt+F12 is virtually never contested.
  screenshotHotkey: 'Alt+F12',
  dataDir: null,
}

/**
 * Resolve the effective data directory from settings + environment.
 * - If the user has set `dataDir` in settings, use it (absolute).
 * - Otherwise, when packaged, put it next to the exe under `resource/`.
 * - In dev, fall back to `<userData>/resource` so CI/testing clean doesn't depend on repo state.
 */
export function resolveDataDir(userData: string, stored: string | null): string {
  if (stored) return stored
  if (app.isPackaged) {
    return path.join(path.dirname(app.getPath('exe')), 'resource')
  }
  return path.join(userData, 'resource')
}

export class SettingsManager {
  private readonly store: JsonFile<AppSettings>
  private readonly userData: string

  constructor(paths: DataPaths, userData: string) {
    this.store = new JsonFile<AppSettings>(paths.settingsFile, DEFAULTS)
    this.userData = userData
  }

  async get(): Promise<AppSettings> {
    const current = await this.store.read()
    return { ...DEFAULTS, ...current }
  }

  /** Resolved effective data dir (settings value → default). */
  async resolvedDataDir(): Promise<string> {
    const current = await this.get()
    return resolveDataDir(this.userData, current.dataDir)
  }

  async update(partial: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.store.read()
    const next: AppSettings = { ...DEFAULTS, ...current, ...partial }
    await this.store.write(next)
    return next
  }
}