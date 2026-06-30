// electron-builder afterPack hook. Strip Chromium binaries we don't use to
// shave ~30 MB off the installer. Anything deleted here MUST NOT be touched
// by Chrome at runtime — verified by running the app after each removal.
//
// Kept (we use them):
//   ffmpeg.dll, vulkan-1.dll, libGLESv2.dll, libEGL.dll, vk_swiftshader.dll,
//   icudtl.dat, *.pak, snapshots, v8_context_snapshot.bin
//
// Removed (gated by feature flags Chrome doesn't reach):
//   dxcompiler.dll       — WebGPU HLSL compiler, ~25 MB
//   d3dcompiler_47.dll   — Legacy D3D9 shader compiler, ~5 MB
//   dxil.dll             — DirectX intermediate language signer
//   LICENSES.chromium.html — 20 MB of legal text; keep a token license in build/
const fs = require('node:fs/promises')
const path = require('node:path')

const STRIP_FILES = [
  'dxcompiler.dll',
  'd3dcompiler_47.dll',
  'dxil.dll',
  'LICENSES.chromium.html',
]

module.exports = async (context) => {
  const dir = context.appOutDir
  for (const name of STRIP_FILES) {
    const target = path.join(dir, name)
    try {
      await fs.rm(target, { force: true })
      console.log(`[after-pack] stripped ${name}`)
    } catch (err) {
      console.warn(`[after-pack] could not strip ${name}:`, err.message)
    }
  }
}
