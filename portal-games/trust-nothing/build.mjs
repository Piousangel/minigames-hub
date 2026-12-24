#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../..')
const distDir = path.join(__dirname, 'dist')

function findEsbuild() {
  const candidates = [
    path.join(repoRoot, 'node_modules/.pnpm/node_modules/.bin/esbuild'),
    path.join(repoRoot, 'node_modules/.bin/esbuild'),
    path.join(__dirname, 'node_modules/.bin/esbuild'),
  ]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  return 'esbuild'
}

rmSync(distDir, { recursive: true, force: true })
mkdirSync(distDir, { recursive: true })

const esbuildBin = findEsbuild()
execFileSync(
  esbuildBin,
  [
    path.join(__dirname, 'src/main.ts'),
    '--bundle',
    '--minify',
    '--format=esm',
    '--target=es2020',
    `--outfile=${path.join(distDir, 'app.js')}`,
  ],
  { stdio: 'inherit' },
)

copyFileSync(path.join(__dirname, 'index.html'), path.join(distDir, 'index.html'))
copyFileSync(path.join(__dirname, 'src/style.css'), path.join(distDir, 'style.css'))

const files = ['index.html', 'style.css', 'app.js']
let totalBytes = 0
for (const f of files) {
  const sz = statSync(path.join(distDir, f)).size
  totalBytes += sz
  console.log(`  ${f.padEnd(12)} ${(sz / 1024).toFixed(2)} KB`)
}
console.log(`TOTAL BUNDLE: ${(totalBytes / 1024).toFixed(2)} KB (${totalBytes} bytes)`)
