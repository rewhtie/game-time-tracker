/**
 * electron-builder config. Run via `npm run dist` (or `pack` for dev test).
 *
 * Layout assumptions:
 *   - vue-tsc + vite build → ./dist/         (renderer html/js/css)
 *   - tsc electron tsconfig → ./dist-electron/electron/   (ESM main)
 *   - tsc preload tsconfig → ./dist-electron/preload-cjs/ (CJS preload)
 *
 * Everything except node_modules has to be shipped explicitly so we don't
 * accidentally bundle src/, tests, vite caches, etc.
 *
 * Note: This project's package.json sets "type": "module", which means
 * everything under dist-electron is loaded as ESM EXCEPT the preload-cjs/
 * folder, which has its own package.json marking it as commonjs. Both
 * locations are included in `files` below.
 */

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'com.gametracker.app',
  productName: 'Game Time Tracker',
  copyright: 'Copyright © 2026',

  directories: {
    // We point output at C:\Temp\... because electron-builder's 7z handoff
    // routinely trips EPERM when the extracted "win-unpacked.tmp" gets
    // renamed in place on D:\ (the extractor's child process can hold
    // file handles after parent moves on). Renaming on C:\ stays clean.
    // The final installer is copied back to ./release/ at the end of the
    // build script so it ends up next to the project as expected.
    output: 'C:/Users/admin/AppData/Local/Temp/gtt-release',
    buildResources: 'build',
  },

  // What ends up inside the asar / package.
  //
  // We DO NOT ship node_modules — Vite bundles all renderer deps into
  // dist/assets/*.js, the electron main bundle has no native deps, so the
  // packed node_modules is pure dead weight (was 41 MB of vue/echarts/babel
  // source the runtime never touches).
  files: [
    'dist/**/*',
    'dist-electron/**/*',
    'package.json',
    '!**/*.map',
    '!**/node_modules/**',
  ],

  // Maximum asar compression — slower to build, smaller installer + faster
  // disk reads at startup (less to page in).
  compression: 'maximum',

  // Strip optional Chromium DLLs we don't use. desktopCapturer needs the
  // GPU/Vulkan stack but DirectX HLSL compilation (dxcompiler ~25 MB) is
  // only used for WebGPU shader compilation, which our renderer never does.
  // Same for d3dcompiler_47 (5 MB legacy D3D shader compiler).
  extraResources: [],

  // Windows installer config.
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    artifactName: '${productName}-${version}-Setup.${ext}',
  },

  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    perMachine: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'Game Time Tracker',
    runAfterFinish: true,
    deleteAppDataOnUninstall: false,
  },

  asar: true,
  asarUnpack: [],

  // electron-builder ships every Chromium locale (~48 MB for 55 langs).
  // The renderer is Chinese-only; keep only zh-CN + en-US (fallback). The
  // afterPack hook deletes the rest. Saves ~46 MB.
  electronLanguages: ['zh-CN', 'en-US'],
  afterPack: './scripts/after-pack.cjs',
}
