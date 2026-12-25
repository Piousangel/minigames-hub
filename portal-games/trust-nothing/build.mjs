#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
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

// Bundle TypeScript as classic IIFE (no ES module CORS failures under file://!)
const jsOut = execFileSync(
  esbuildBin,
  [
    path.join(__dirname, 'src/main.ts'),
    '--bundle',
    '--minify',
    '--format=iife',
    '--target=es2020',
  ],
  { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
)

// Minify CSS via esbuild for ultra-fast cold load
const cssOut = execFileSync(
  esbuildBin,
  [
    path.join(__dirname, 'src/style.css'),
    '--minify',
  ],
  { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
)

const safeJs = jsOut.replace(/<\/script>/gi, '<\\/script>')
const safeCss = cssOut.replace(/<\/style>/gi, '<\\/style>')

const template = readFileSync(path.join(__dirname, 'index.html'), 'utf8')
const singleHtml = template
  .replace(
    /<link\s+rel="stylesheet"\s+href="\.\/style\.css"\s*\/?>/i,
    () => `<style>${safeCss.trim()}</style>`,
  )
  .replace(
    /<script\b[^>]*src="\.\/app\.js"[^>]*><\/script>/i,
    () => `<script>${safeJs.trim()}</script>`,
  )

if (/type\s*=\s*["']module["']/i.test(singleHtml)) {
  throw new Error('Build output must not contain <script type="module"> (breaks file:// CORS)')
}

const outHtmlPath = path.join(distDir, 'index.html')
writeFileSync(outHtmlPath, singleHtml, 'utf8')

const sz = statSync(outHtmlPath).size
console.log(`  index.html   ${(sz / 1024).toFixed(2)} KB (self-contained IIFE inline bundle)`)
console.log(`TOTAL BUNDLE: ${(sz / 1024).toFixed(2)} KB (${sz} bytes)`)
