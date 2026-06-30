#!/usr/bin/env node
// Launch Electron with ELECTRON_RUN_AS_NODE *removed* from the env, then forward args.
// (cross-env with `VAR=` sets an empty string, which still trips Electron's snapshot init.)
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const require = createRequire(import.meta.url)
const electronPath = require('electron')

const child = spawn(electronPath, ['.', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env,
})

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 0)
})
