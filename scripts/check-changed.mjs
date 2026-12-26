#!/usr/bin/env node
/**
 * 只檢查「這次改到的部分」：型別 → 改到的檔和直接用到它的程式的單元測試 → 對到的畫面測試（e2e）。
 * 做法同 ai-memory `Hook/templates/check-changed.mjs`（Zero 2026-12-26：動到什麼就測什麼，還有用到它的地方）。
 * 畫面測試不 import 原始碼，靠下面 SCREENS 這張表對；新增畫面或 spec 要補一列。
 * 表上沒有的原始碼改動跑主流程。整套由每週週測跑。
 * `--list` 只列出會跑哪些測試，不執行。
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

// -z：中文檔名才不會變成帶引號的跳脫字串
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean)
const files = [...new Set([...git('diff', '-z', '--name-only', 'HEAD'), ...git('ls-files', '-z', '--others', '--exclude-standard')])]
  .filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs|vue|json|css)$/.test(f) && !/^(docs|public)\//.test(f))
// 刪掉的檔也算改動：別的檔還引用它時要靠型別檢查抓（審查提示試跑 2026-12-10 抓到）；eslint 與測試只能給還在的檔
const existing = files.filter((f) => existsSync(f) && !/\.(json|css)$/.test(f))

if (files.length === 0) {
  console.log('[check:changed] 沒有改到程式檔，略過')
  process.exit(0)
}
const listOnly = process.argv.includes('--list')

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const scripts = pkg.scripts || {}
const deps = { ...pkg.dependencies, ...pkg.devDependencies }
const run = (label, cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit' })
  console.log(`[check:changed] ${label} → exit ${r.status}`)
  return r.status === 0
}

// 畫面測試 ← 哪些檔改了要跑它
const MAIN_FLOW = 'e2e/flow.spec.ts'
const SCREENS = {
  [MAIN_FLOW]: /^src\/(App|main|store|components\/(Shell|TopBar|EditorCanvas|ExportDialog|LayersPanel|PropsPanel)|core\/(render|export|storage|defaults))\b/,
  'e2e/events.spec.ts': /^src\/(store|components\/(EventHome|Shell)|core\/(storage|merge))\b/,
  'e2e/fixes.spec.ts': /^src\/(issuesStore|components\/(WallView|IssuesPanel|PropsPanel|EditorCanvas|Num|PaintEditor)|core\/(issues|photos|box|fit|alpha|thumbs|images))\b/,
  'e2e/medals.spec.ts': /^src\/(components\/DataPanel|core\/(medals|medalmatch|demo-medals))\b/,
  'e2e/package.spec.ts': /^src\/(usePackageIn|components\/(DropZone|Welcome)|core\/(package|packageZip))\b/,
  'e2e/roster-fixes.spec.ts': /^src\/(components\/DataPanel|core\/(roster|demo-roster))\b/,
  'e2e/u.spec.ts': /^src\/(components\/(PropsPanel|Num|EditorCanvas|LayersPanel)|core\/box)\b/,
}
function pickScreens(changed) {
  const picked = new Set(changed.filter((f) => /^e2e\/.+\.spec\.ts$/.test(f) && existsSync(f)))
  for (const file of changed.filter((f) => f.startsWith('src/') && !/\.test\./.test(f))) {
    const hit = Object.keys(SCREENS).filter((spec) => SCREENS[spec].test(file) && existsSync(spec))
    for (const spec of hit.length ? hit : [MAIN_FLOW]) picked.add(spec)
  }
  return [...picked].sort()
}

const HUB_LIMIT = 10 // 直接引用的測試超過這個數就不整批展開
const TEST_FILE = /^(?!e2e\/).+\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/
const IMPORT = /(?:\bfrom|\bimport|\brequire|\bnew URL)\s*\(?\s*['"`]((?:\.{1,2}\/|@\/)[^'"`\n]*)['"`]/g
const noExt = (f) => f.replace(/\.(ts|tsx|js|jsx|mjs|cjs|vue)$/, '')
/** 測試裡寫的路徑 → 專案裡的路徑（不含副檔名）。`@/` 的對應跟專案別名不同就改這裡。 */
const target = (spec, from) => noExt(spec.startsWith('@/') ? `src/${spec.slice(2)}` : path.posix.join(path.posix.dirname(from), spec))

/** 改到的檔＋直接用到它的程式。 */
function withUsers(sources, tests, refs) {
  if (!sources.length) return []
  const code = git('ls-files', '-z', '--cached', '--others', '--exclude-standard')
    .filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs|vue)$/.test(f) && !tests.includes(f) && !f.startsWith('e2e/') && existsSync(f))
  const imports = code.map((f) => [f, refs(f)])
  const out = new Set(sources)
  for (const file of sources) {
    const wanted = [noExt(file), noExt(file).replace(/\/index$/, '')]
    const users = imports.filter(([f, set]) => f !== file && wanted.some((w) => set.has(w))).map(([f]) => f)
    if (users.length > HUB_LIMIT) console.log(`[check:changed] ${file} 有 ${users.length} 個地方在用，只跑它自己的測試和主流程`)
    else users.forEach((u) => out.add(u))
  }
  return [...out]
}

function pickTests(changed) {
  const tests = [...new Set(git('ls-files', '-z', '--cached', '--others', '--exclude-standard'))].filter((f) => TEST_FILE.test(f) && existsSync(f))
  const picked = new Set(changed.filter((f) => tests.includes(f)))
  const sources = changed.filter((f) => !TEST_FILE.test(f))
  const refs = (f) => new Set([...readFileSync(f, 'utf8').matchAll(IMPORT)].map((m) => target(m[1], f)))
  const imports = new Map(sources.length ? tests.map((t) => [t, refs(t)]) : [])
  for (const file of withUsers(sources, tests, refs)) {
    const wanted = [noExt(file), noExt(file).replace(/\/index$/, '')]
    const name = path.posix.basename(noExt(file))
    let direct = [...imports].filter(([, set]) => wanted.some((w) => set.has(w))).map(([t]) => t)
    if (direct.length > HUB_LIMIT) {
      console.log(`[check:changed] ${file} 很多測試共用，不整批展開`)
      direct = direct.filter((t) => new RegExp(`^${name}[-A-Z]`).test(path.posix.basename(t)))
    }
    direct.forEach((t) => picked.add(t))
    if (name !== 'index') {
      tests.filter((t) => path.posix.basename(t).split('.')[0].toLowerCase() === name.toLowerCase()).forEach((t) => picked.add(t))
    }
  }
  return [...picked].sort()
}

if (listOnly) {
  ;[...pickTests(files), ...pickScreens(files)].forEach((t) => console.log(t))
  process.exit(0)
}

const results = []
if (existing.length && readdirSync('.').some((f) => /^eslint\.config\.|^\.eslintrc/.test(f))) {
  results.push(run(`eslint（${existing.length} 檔）`, 'npx', ['eslint', '--no-warn-ignored', ...existing]))
}
const typecheck = ['typecheck', 'type-check'].find((s) => scripts[s])
if (typecheck) results.push(run(`型別 ${typecheck}`, 'npm', ['run', typecheck, '--silent']))
if (deps.vitest) {
  const tests = pickTests(files)
  if (tests.length) results.push(run(`改到的測試（${tests.length} 檔）`, 'npx', ['vitest', 'run', ...tests]))
  else console.log('[check:changed] 沒有直接對應的測試檔；要測這次的行為就補一支')
}
const screens = pickScreens(files)
if (screens.length) results.push(run(`畫面測試（${screens.length} 檔）`, 'npx', ['playwright', 'test', ...screens, '--trace=off']))
if (results.length === 0) console.log('[check:changed] 沒有 eslint、型別指令或 vitest，什麼都沒檢查：請補上至少一項')

process.exit(results.length > 0 && results.every(Boolean) ? 0 : 1)
