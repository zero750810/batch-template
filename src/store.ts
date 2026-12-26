import { computed, reactive, ref, watch } from 'vue'
import { imageHasOpaqueEdges } from './core/alpha'
import { boxToOverride, effectiveBox, type Box } from './core/box'
import { newLayer, uid } from './core/defaults'
import { blobToDataUrl, dataUrlToBlob, decodeImage, imageType } from './core/images'
import { isPictureName, refused } from './core/packageZip'
import { isTemplate } from './core/validate'
import { matchMedals, normalizeMedalName, stemOf } from './core/medalmatch'
import { matchPhotos, PHOTO_COLUMN, photosToReplace } from './core/photos'
import { okPhotoKey } from './core/issues'
import { mergeMeta, same, type Meta, type PhotoFileMeta } from './core/merge'
import type { Assets, ImageInfo } from './core/render'
import { buildPeople, defaultAwardPick, mainSheet, pickedAwards, readRosterFile, remapByRow, type AwardPick, type ParsedRoster, type Sheet } from './core/roster'
import * as storage from './core/storage'
import type { BoxOverride, FontMeta, Layer, LayerType, Person, PersonOverrides, Template, TextLayer } from './core/types'

export type { PhotoFileMeta }

export const emptyTemplate = (): Template => ({ width: 1440, height: 2160, layers: [], assets: [], fonts: [], medals: [] })

export const state = reactive({
  /** 現在開著哪一場活動；null＝在「這次是哪一場活動」 */
  eventId: null as string | null,
  eventName: '',
  events: [] as storage.EventEntry[],
  /** 別的分頁把這場刪了之類，回到選活動畫面時要講的話 */
  notice: '',
  /** 最近一次自動存檔沒成功 */
  saveFailed: false,
  template: emptyTemplate(),
  headers: [] as string[],
  rawRows: [] as Record<string, string>[],
  awardRows: [] as ParsedRoster['awardRows'],
  idColumn: null as string | null,
  nameColumn: null as string | null,
  rosterName: '',
  rosterRev: '',
  sheets: [] as Sheet[],
  awardPick: null as AwardPick | null,
  okPhotos: [] as string[],
  /** 名單裡有資料、卻一個獎都沒讀到的工作表名（空字串＝沒有） */
  unreadAwardSheet: '',
  photoFiles: [] as PhotoFileMeta[],
  overrides: {} as Record<string, PersonOverrides>,
  currentPersonId: '',
  selectedLayerId: '',
  solo: false,
  tab: 'layers' as 'layers' | 'data' | 'issues',
  /** 中間看的是單張編輯，還是全部的縮圖牆 */
  view: 'edit' as 'edit' | 'wall',
  /** 從縮圖牆點開一張：只放大、只調這個人，不出現改版型的面板 */
  focus: false,
  /** 整包裡網站處理不了、要請 AI 修的地方 */
  packageProblems: [] as string[],
  /** 0 = 自動縮放到視窗 */
  zoom: 0,
  /** 圖片、字型載入完成就加一，通知畫布重畫 */
  imageVersion: 0,
  ready: false,
  /** 正在做耗時的事時的說明文字（空字串＝沒有） */
  busy: '',
})

/** 耗時動作包起來：畫面上會出現忙碌提示 */
export async function withBusy<T>(label: string, fn: () => Promise<T>): Promise<T> {
  if (state.busy) return fn() // 已經有提示了（巢狀呼叫）
  state.busy = label
  await new Promise((r) => setTimeout(r, 30)) // 讓提示先畫出來
  try { return await fn() } finally { state.busy = '' }
}

/** 不放進響應式系統的大物件 */
const runtime = {
  assetBlobs: new Map<string, Blob>(),
  assetImages: new Map<string, ImageInfo>(),
  photoBlobs: new Map<string, Blob>(),
  photoImages: new Map<string, ImageInfo>(),
  fontBlobs: new Map<string, Blob>(),
}

/** 這個分頁記得：每張照片載入的是哪一次放的 */
const photoRevs = new Map<string, string | undefined>()

/** 還沒做完、會動到內容的事。換一場活動前要等它們做完 */
const pending = new Set<Promise<unknown>>()
export function track<T>(job: Promise<T>): Promise<T> {
  pending.add(job)
  const done = () => void pending.delete(job)
  job.then(done, done)
  return job
}
/**
 * 開始做事時記下是哪一場：圖和字型只會寫回這一場；
 * 做到一半這場被關掉（例如別的分頁刪了它），gone() 會是 true，就要停手，不可以動到畫面上的別場。
 */
function here() {
  const id = state.eventId, at = epoch
  const gone = () => at !== epoch
  return {
    gone,
    check: () => { if (gone()) throw new Error('這場活動已經關掉了') },
    putBlob: async (key: string, blob: Blob) => { if (id !== null) await storage.putBlob(id, key, blob) },
    delBlobs: async (keys: string[]) => { if (id !== null) await storage.delBlobs(id, keys) },
  }
}

const built = computed(() => buildPeople(state.rawRows, state.awardRows, state.idColumn, state.nameColumn))
export const people = computed<Person[]>(() => built.value.people)
export const orphanAwards = computed(() => built.value.orphanAwards)
export const photoMatch = computed(() => matchPhotos(people.value, state.photoFiles.map((f) => f.name)))
/** 正規化後的獎項名稱 → 獎牌圖的 asset id（檔名重複時以排序在前的為準，與 matchMedals 一致） */
const medalIndex = computed(() => {
  const m = new Map<string, string>()
  const sorted = [...state.template.medals].sort((a, b) => a.file.localeCompare(b.file, 'zh-Hant'))
  for (const x of sorted) {
    const k = normalizeMedalName(stemOf(x.file))
    if (!m.has(k)) m.set(k, x.id)
  }
  return m
})
export const medalMatch = computed(() => matchMedals(people.value, state.template.medals.map((m) => m.file)))
export const currentPerson = computed(() => people.value.find((p) => p.id === state.currentPersonId) ?? people.value[0])
export const selectedLayer = computed(() => state.template.layers.find((l) => l.id === state.selectedLayerId))

export const assets: Assets = {
  medal: () => undefined,
  image: (id) => runtime.assetImages.get(id),
  photo: (pid) => {
    const f = photoMatch.value.byPerson[pid]
    return f ? runtime.photoImages.get(f) : undefined
  },
}
assets.medal = (name) => {
  const id = medalIndex.value.get(normalizeMedalName(name))
  return id ? runtime.assetImages.get(id) : undefined
}
export const photoMeta = (pid: string) => {
  const f = photoMatch.value.byPerson[pid]
  return f ? state.photoFiles.find((x) => x.name === f) : undefined
}
export const assetInfo = (id: string) => runtime.assetImages.get(id)

const urlCache = new Map<string, string>()
/** 圖片素材的預覽網址（每張只建一次） */
export const assetUrl = (id: string) => {
  const b = runtime.assetBlobs.get(id)
  if (!b) return ''
  if (!urlCache.has(id)) urlCache.set(id, URL.createObjectURL(b))
  return urlCache.get(id)!
}

// ---------- 圖層 ----------
export function addLayer(type: LayerType): Layer {
  const l = newLayer(type, state.template.width, state.template.height)
  const n = state.template.layers.filter((x) => x.type === type).length + 1
  l.name = `${l.name}${n > 1 ? ` ${n}` : ''}`
  state.template.layers.push(l)
  state.selectedLayerId = l.id
  // 回傳放進狀態後的「響應式」那份，之後改它畫面才會跟著更新
  return state.template.layers[state.template.layers.length - 1]
}

const anchorFor = (l: Layer) => (l.type === 'photo' ? 'bottom-center' : l.type === 'medal' ? 'center' : null)
/** 「只調這個人」打開時正在調的那個人 */
export const soloPerson = computed(() => (state.solo ? currentPerson.value : undefined))

/** 面板要顯示的框：「只調這個人」時是這個人實際的位置與大小，否則是共用版型的 */
export function layerBox(l: Layer): Box {
  const person = soloPerson.value, anchor = anchorFor(l)
  const base = { x: l.x, y: l.y, width: l.width, height: l.height }
  return person && anchor ? effectiveBox(base, state.overrides[person.id]?.[l.id], anchor) : base
}

/** 在面板改一個數字。「只調這個人」時只存成這個人的覆寫（一律等比）；其他圖層在這個模式下不能改 */
export function setLayerBox(l: Layer, key: keyof Box, v: number) {
  if (!soloPerson.value) { l[key] = v; return }
  const anchor = anchorFor(l), cur = layerBox(l)
  // 只是點進欄位又離開（送回畫面上四捨五入過的數字）不算調整
  if (!anchor || r1(cur[key]) === r1(v)) return
  const next = { ...cur, [key]: v }
  if (key === 'width') next.height = (cur.height * v) / cur.width
  if (key === 'height') next.width = (cur.width * v) / cur.height
  setOverride(soloPerson.value.id, l.id, boxToOverride(l, next, anchor))
}

export type AlignHow = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'
const r1 = (n: number) => Math.round(n * 10) / 10

/** 對齊畫面。一般模式改模板；單人微調模式下，照片框與獎牌組改成存進該人的覆寫（其他圖層不適用）。 */
export function alignLayer(l: Layer, how: AlignHow) {
  const W = state.template.width, H = state.template.height
  const person = currentPerson.value
  const anchor = anchorFor(l)
  const solo = state.solo && person && anchor
  const cur = solo ? effectiveBox(l, state.overrides[person!.id]?.[l.id], anchor!) : { x: l.x, y: l.y, width: l.width, height: l.height }
  const next = { ...cur }
  if (how === 'left') next.x = 0
  if (how === 'hcenter') next.x = (W - cur.width) / 2
  if (how === 'right') next.x = W - cur.width
  if (how === 'top') next.y = 0
  if (how === 'vcenter') next.y = (H - cur.height) / 2
  if (how === 'bottom') next.y = H - cur.height
  if (solo) setOverride(person!.id, l.id, boxToOverride(l, next, anchor!))
  else { l.x = r1(next.x); l.y = r1(next.y) }
}

const CAP = 100
/** 名單頁的「放到畫面」：新增一個綁好欄位的文字圖層，依序往下錯開 */
export function addBoundText(field: string) {
  const l = addLayer('text') as TextLayer
  const n = state.template.layers.filter((x) => x.type === 'text' && x !== l && (x as TextLayer).bind).length
  l.bind = field
  l.name = field
  const h = Math.round(state.template.height * 0.06)
  l.x = Math.round(state.template.width * 0.08)
  l.width = Math.round(state.template.width * 0.5)
  l.height = h
  l.y = Math.min(state.template.height - h - 20, Math.round(state.template.height * 0.6) + (n % 8) * Math.round(h * 1.15) + Math.floor(n / 8) * CAP)
  l.style.fontSize = Math.round(h * 0.75)
  return l
}

export function removeLayer(id: string) {
  const i = state.template.layers.findIndex((l) => l.id === id)
  if (i < 0) return
  state.template.layers.splice(i, 1)
  if (state.selectedLayerId === id) state.selectedLayerId = ''
}

/** dir = 1 往上（畫面更前面）、-1 往下 */
export function moveLayer(id: string, dir: 1 | -1) {
  const ls = state.template.layers
  const i = ls.findIndex((l) => l.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ls.length) return
  ;[ls[i], ls[j]] = [ls[j], ls[i]]
}

/** 拖曳排序：把 id 這層放到 targetId 這層的位置 */
export function reorderLayer(id: string, targetId: string) {
  const ls = state.template.layers
  const from = ls.findIndex((l) => l.id === id)
  const to = ls.findIndex((l) => l.id === targetId)
  if (from < 0 || to < 0 || from === to) return
  const [m] = ls.splice(from, 1)
  ls.splice(to, 0, m)
}

export function duplicateLayer(id: string) {
  const l = state.template.layers.find((x) => x.id === id)
  if (!l) return
  const c = JSON.parse(JSON.stringify(l)) as Layer
  c.id = uid()
  c.name = `${l.name} 複本`
  c.x += 30
  c.y += 30
  const i = state.template.layers.indexOf(l)
  state.template.layers.splice(i + 1, 0, c)
  state.selectedLayerId = c.id
}

// ---------- 圖片素材與字型 ----------
export function addAssetFile(file: Blob, name: string): Promise<string> {
  return track(storeAsset(here(), file, name))
}
async function storeAsset(at: ReturnType<typeof here>, file: Blob, name: string): Promise<string> {
  const id = uid('a')
  const info = await decodeImage(file)
  at.check()
  runtime.assetBlobs.set(id, file)
  runtime.assetImages.set(id, info)
  state.template.assets.push({ id, name, mime: file.type || 'image/png' })
  await at.putBlob(`asset:${id}`, file)
  at.check()
  state.imageVersion++
  return id
}

// ---------- 獎牌圖庫 ----------
/** 放進一批獎牌圖；同檔名會取代舊的。回傳實際放入的張數 */
export async function addMedalFiles(files: File[]): Promise<{ count: number; bad: string[] }> {
  const imgs = files.filter((f) => /^image\//.test(f.type) || isPictureName(f.name))
  const bad: string[] = []
  const at = here()
  return track(withBusy('正在放入獎牌圖…', async () => {
    let n = 0
    for (const f of imgs) {
      if (at.gone()) break
      try {
        const id = await storeAsset(at, f, f.name) // 新的讀得進來才動舊的
        if (state.template.medals.some((m) => m.file === f.name)) await removeMedal(f.name)
        state.template.medals.push({ id, file: f.name })
        n++
      } catch (e) { console.warn('獎牌圖讀不進來', f.name, e); bad.push(f.name) }
    }
    return { count: n, bad }
  }))
}

export function removeMedal(file: string): Promise<void> {
  const i = state.template.medals.findIndex((m) => m.file === file)
  if (i < 0) return Promise.resolve()
  const { id } = state.template.medals[i]
  state.template.medals.splice(i, 1)
  const j = state.template.assets.findIndex((a) => a.id === id)
  if (j >= 0) state.template.assets.splice(j, 1)
  runtime.assetBlobs.delete(id); runtime.assetImages.delete(id)
  state.imageVersion++
  return track(here().delBlobs([`asset:${id}`])) // 畫面上的狀態先同步清掉，儲存空間稍後跟上
}

export async function removeAllMedals() {
  await Promise.all([...state.template.medals].map((m) => removeMedal(m.file)))
}

/** 把圖片放進選中的圖片圖層（或獎牌底圖），回傳 asset id */
/** 存圖要時間，這中間別的分頁可能讓版型整個換新，所以圖層一律用 id 重新找 */
const imageLayer = (id: string) => state.template.layers.find((x): x is Layer & { type: 'image' } => x.id === id && x.type === 'image')

export function setLayerImage(layerId: string, file: File) {
  return track(putLayerImage(layerId, file))
}
async function putLayerImage(layerId: string, file: File) {
  if (!imageLayer(layerId)) return
  const id = await addAssetFile(file, file.name)
  const l = imageLayer(layerId)
  if (!l) return
  const info = runtime.assetImages.get(id)!
  const wasEmpty = !l.assetId
  l.assetId = id
  if (wasEmpty) {
    const s = Math.min(state.template.width / info.width, state.template.height / info.height, 1)
    if (l.width === state.template.width && l.height === state.template.height) {
      l.width = Math.round(info.width * s)
      l.height = Math.round(info.height * s)
      if (s < 1 || info.width > state.template.width) { l.x = 0; l.y = 0 }
    }
    if (l.name.startsWith('圖片')) l.name = file.name.replace(/\.[^.]+$/, '')
  }
}

export function addImageLayerFromFile(file: File) {
  return track(newImageLayer(file))
}
async function newImageLayer(file: File) {
  const layerId = addLayer('image').id
  let id: string
  try { id = await addAssetFile(file, file.name) } catch (e) { removeLayer(layerId); throw e } // 不留一個空框
  const l = imageLayer(layerId)
  if (!l) return
  const info = runtime.assetImages.get(id)!
  l.assetId = id
  l.name = file.name.replace(/\.[^.]+$/, '')
  // 與畫布同尺寸（或更大）的圖當作整張底圖，其餘保持原尺寸置中偏上
  if (info.width >= state.template.width * 0.95 && info.height >= state.template.height * 0.95) {
    l.x = 0; l.y = 0; l.width = state.template.width; l.height = state.template.height
    l.locked = true // 整張底圖先鎖住，才不會在畫面上點不到後面的東西
  } else {
    const s = Math.min(1, state.template.width / info.width)
    l.width = Math.round(info.width * s)
    l.height = Math.round(info.height * s)
    l.x = Math.round((state.template.width - l.width) / 2)
    l.y = 40
  }
  return l
}

export function addFont(file: File): Promise<FontMeta> {
  return track(storeFont(here(), file))
}
async function storeFont(at: ReturnType<typeof here>, file: File): Promise<FontMeta> {
  const family = `上傳字型-${uid('f').slice(2)}`
  const buf = await file.arrayBuffer()
  const face = new FontFace(family, buf)
  await face.load()
  at.check()
  document.fonts.add(face)
  const meta: FontMeta = { family, name: file.name, mime: file.type || 'font/ttf' }
  const blob = new Blob([buf], { type: meta.mime })
  runtime.fontBlobs.set(family, blob)
  state.template.fonts.push(meta)
  await at.putBlob(`font:${family}`, blob)
  at.check()
  state.imageVersion++
  return meta
}

async function registerFont(meta: FontMeta, blob: Blob, stale: () => boolean) {
  const face = new FontFace(meta.family, await blob.arrayBuffer())
  await face.load()
  if (stale()) return
  document.fonts.add(face)
  runtime.fontBlobs.set(meta.family, blob)
}

// ---------- 名單與照片 ----------
export function applyRoster(r: ParsedRoster, fileName: string) {
  const before = new Map(people.value.map((p) => [`${p.id}\n${p.name}`, photoMatch.value.byPerson[p.id]]))
  state.headers = r.headers
  state.rawRows = r.rows
  state.awardRows = r.awardRows
  state.idColumn = r.idColumn
  state.nameColumn = r.nameColumn
  state.rosterName = fileName
  state.rosterRev = uid('r')
  state.sheets = r.sheets ?? []
  state.awardPick = null
  state.unreadAwardSheet = r.unreadAwardSheet ?? ''
  state.overrides = {}
  state.currentPersonId = people.value[0]?.id ?? ''
  // 在網站上換過照片後又匯入同一份名單：名單寫的還是舊檔名，已經不在了，就沿用換好的那張
  const missing = new Set(photoMatch.value.missing)
  people.value.forEach((p, i) => {
    const had = missing.has(p.id) && before.get(`${p.id}\n${p.name}`)
    if (had) state.rawRows[i][PHOTO_COLUMN] = had
  })
}

/** 讀不到獎項時，人指定哪張工作表、哪一欄 */
export function setAwardPick(change: Partial<AwardPick>) {
  const sheet = change.sheet ?? state.awardPick?.sheet ?? state.unreadAwardSheet ?? ''
  const now = !state.awardPick || (change.sheet && change.sheet !== state.awardPick.sheet) ? defaultAwardPick(state.sheets, sheet) : state.awardPick
  const pick = { ...now, ...change }
  state.awardPick = pick
  state.awardRows = pickedAwards(state.sheets, pick)
  state.unreadAwardSheet = state.awardRows.length ? '' : pick.sheet
}
/** 名單那張表（獎項和人寫在同一張時，不用另外選編號欄） */
export const rosterSheetName = computed(() => mainSheet(state.sheets)?.name ?? '')

export function confirmPhoto(personId: string) {
  const p = people.value.find((x) => x.id === personId)
  const file = photoMatch.value.byPerson[personId]
  if (!p || !file) return
  const key = okPhotoKey(p.name, file, state.photoFiles.find((f) => f.name === file)?.rev)
  if (!state.okPhotos.includes(key)) state.okPhotos = [...state.okPhotos, key]
}

export async function importRosterFile(file: File) {
  const at = here()
  await track(withBusy('正在讀取名單…', async () => {
    const r = await readRosterFile(file)
    if (!at.gone()) applyRoster(r, file.name)
  }))
}

/** bad＝打不開、已略過的檔名；saved＝false 表示瀏覽器空間不夠，關掉分頁就會不見 */
/** same＝這一批裡撞名的檔名，與撞名的總張數（只用得到每個檔名的最後一張） */
export interface PhotosAdded { count: number; bad: string[]; saved: boolean; same: { names: string[]; total: number } }

export async function addPhotoFiles(files: File[]): Promise<PhotosAdded> {
  const at = here()
  return track(withBusy(`正在處理 ${files.length} 張照片…`, async () => {
    const before = { ...photoMatch.value.byPerson }
    const r = await storePhotos(at, files)
    if (at.gone()) return { count: 0, bad: r.bad, saved: r.saved, same: r.same }
    const moves = photosToReplace(people.value, r.names, before)
    const old = moves.map((x) => before[x.personId])
    for (const x of moves) pointPhoto(x.personId, x.file)
    const saved = await dropReplaced(old)
    state.imageVersion++
    return { count: r.names.length, bad: r.bad, saved: r.saved && saved, same: r.same }
  }))
}

async function storePhotos(at: ReturnType<typeof here>, files: File[]) {
  const seen = new Map<string, number>(), bad: string[] = []
  let saved = true
  for (const f of files) {
    if (!/^image\//.test(f.type) && !/\.(png|webp|jpe?g)$/i.test(f.name)) continue
    let info: ImageInfo
    try { info = await decodeImage(f) } catch { bad.push(f.name); continue }
    if (at.gone()) break
    const meta: PhotoFileMeta = { name: f.name, rev: uid('p'), size: f.size, width: info.width, height: info.height, opaque: imageHasOpaqueEdges(info.source as HTMLImageElement & { width: number; height: number }) }
    runtime.photoBlobs.set(f.name, f)
    runtime.photoImages.set(f.name, info)
    photoRevs.set(f.name, meta.rev)
    const i = state.photoFiles.findIndex((x) => x.name === f.name)
    if (i >= 0) state.photoFiles[i] = meta
    else state.photoFiles.push(meta)
    seen.set(f.name, (seen.get(f.name) ?? 0) + 1)
    try { await at.putBlob(`photo:${f.name}`, f) } catch (e) { console.warn('瀏覽器存不下', e); saved = false }
  }
  const dup = [...seen].filter(([, n]) => n > 1)
  return { names: [...seen.keys()], bad, saved, same: { names: dup.map(([n]) => n), total: dup.reduce((sum, [, n]) => sum + n, 0) } }
}

export function setIdColumn(column: string | null) {
  const old = people.value.map((p) => p.id)
  state.idColumn = column
  const next = remapByRow(old, people.value.map((p) => p.id), state.overrides, state.currentPersonId)
  state.overrides = next.byId
  state.currentPersonId = next.current
}

/** 名單的列和 people 一對一，順序相同 */
function pointPhoto(personId: string, file: string) {
  const i = people.value.findIndex((p) => p.id === personId)
  if (i >= 0) state.rawRows[i][PHOTO_COLUMN] = file
}

/** 被換掉、已經沒有人用的舊照片移除。先把新的對應存好才刪，這時關掉分頁也不會兩張都沒有 */
async function dropReplaced(old: (string | undefined)[]): Promise<boolean> {
  try { await save() } catch (e) { console.warn('瀏覽器存不下', e); return false }
  for (const f of new Set(old)) if (f && photoMatch.value.unused.includes(f)) await removePhoto(f)
  return true
}

/** 直接替某個人選一張照片，檔名不用對得上，也不會動到其他人。照片打不開會丟錯 */
export function assignPhoto(personId: string, file: File): Promise<{ saved: boolean }> {
  return track(givePhotoTo(here(), personId, file))
}
async function givePhotoTo(at: ReturnType<typeof here>, personId: string, file: File): Promise<{ saved: boolean }> {
  const p = people.value.find((x) => x.id === personId)
  if (!p) return { saved: true }
  const old = photoMatch.value.byPerson[personId]
  const ext = /\.(png|webp|jpe?g)$/i.exec(file.name)?.[0].toLowerCase() ?? '.png'
  const base = `${p.id}-${p.name}`.replace(/[\\/:*?"<>|]/g, '_')
  // 一律用沒人用過的檔名（不看大小寫和副檔名），才不會蓋掉別人也在用的那張
  const stems = new Set(state.photoFiles.map((f) => stemOf(f.name).toLowerCase()))
  let stem = base
  for (let i = 2; stems.has(stem.toLowerCase()); i++) stem = `${base}(${i})`
  const r = await storePhotos(at, [new File([file], stem + ext, { type: file.type })])
  if (at.gone()) return { saved: true }
  if (r.bad.length) throw new Error('照片打不開')
  pointPhoto(personId, stem + ext)
  const saved = await dropReplaced([old])
  state.imageVersion++
  return { saved: r.saved && saved }
}

function dropPhotos(names: string[]): Promise<void> {
  if (!names.length) return Promise.resolve()
  for (const n of names) { runtime.photoBlobs.delete(n); runtime.photoImages.delete(n) }
  state.photoFiles = state.photoFiles.filter((f) => !names.includes(f.name))
  state.imageVersion++
  return track(here().delBlobs(names.map((n) => `photo:${n}`))) // 一筆交易刪完
}
export const removePhoto = (name: string) => dropPhotos([name])
export const removeAllPhotos = () => dropPhotos(state.photoFiles.map((f) => f.name))

// ---------- 換人與單人微調 ----------
export function gotoPerson(id: string) {
  state.currentPersonId = id
}

/** 從縮圖牆點開後，回去時要捲到的那個人 */
export const wallFocus = ref('')

/** 縮圖牆點一張：放大來看，而且只調這個人。文字太長要改的是大家共用的文字框，就直接選到那個框 */
export function openFromWall(personId: string, textLayerId?: string) {
  gotoPerson(personId)
  state.solo = !textLayerId
  state.selectedLayerId = textLayerId ?? state.template.layers.find((l) => l.type === 'photo')?.id ?? ''
  state.focus = !textLayerId
  state.zoom = 0
  state.view = 'edit'
  wallFocus.value = personId
}

export function showWall() {
  if (wallFocus.value) wallFocus.value = state.currentPersonId // 看到別人那張了，就捲到別人
  state.solo = false
  state.focus = false
  state.view = 'wall'
}

/** 離開放大調整，去改大家共用的版型 */
export function editTemplate() {
  state.solo = false
  state.focus = false
  state.view = 'edit'
}

export function personOverrides(id: string): PersonOverrides | undefined {
  return state.overrides[id]
}

export function setOverride(personId: string, layerId: string, ov: BoxOverride) {
  state.overrides[personId] = { ...(state.overrides[personId] ?? {}), [layerId]: ov }
}

export function resetOverrides(personId: string) {
  delete state.overrides[personId]
}

export const hasOverride = (personId: string) => !!state.overrides[personId] && Object.keys(state.overrides[personId]).length > 0

// ---------- 模板檔 ----------
const FILE_APP = 'batch-template'

export function templateToFile(): Promise<string> {
  return track(buildTemplateFile())
}
async function buildTemplateFile(): Promise<string> {
  // 只帶正在用的圖（圖層和獎牌圖庫）；換掉的舊底圖不給出去
  const used = new Set([...state.template.medals.map((m) => m.id), ...state.template.layers.map((l) => (l.type === 'image' ? l.assetId : null))])
  const assetsOut = []
  for (const a of state.template.assets.filter((a) => used.has(a.id))) {
    const blob = runtime.assetBlobs.get(a.id)
    if (blob) assetsOut.push({ ...a, data: await blobToDataUrl(blob) })
  }
  const fontsOut = []
  for (const f of state.template.fonts) {
    const blob = runtime.fontBlobs.get(f.family)
    if (blob) fontsOut.push({ ...f, data: await blobToDataUrl(blob) })
  }
  return JSON.stringify({ app: FILE_APP, version: 1, template: { ...JSON.parse(JSON.stringify(state.template)), assets: assetsOut, fonts: fontsOut } })
}

/**
 * 先把模板檔整份檢查、解開，有問題就丟錯（原本的版型完全沒動）。
 * 回傳「真的換上去」的動作，讓畫面可以先問人。
 */
export function readTemplateFile(text: string): Promise<() => Promise<void>> {
  return track(checkTemplate(here(), text))
}
async function checkTemplate(at: ReturnType<typeof here>, text: string) {
  let obj: any
  try { obj = JSON.parse(text) } catch { throw new Error('這個檔案不是模板檔') }
  if (obj?.app !== FILE_APP || !obj.template) throw new Error('這個檔案不是模板檔')
  const t = obj.template
  if (!isTemplate(t)) throw new Error('這個模板檔的內容不完整或壞了，沒有載入，你原本的模板沒有變')
  // 先把新檔的圖片與字型全部解開、確認沒問題，才去動舊模板；中途壞掉就原樣保留舊的
  const next: Template = { width: t.width, height: t.height, layers: t.layers, assets: [], fonts: [], medals: Array.isArray(t.medals) ? t.medals : [] }
  const newAssets: { id: string; blob: Blob; info: ImageInfo }[] = []
  const newFonts: { meta: FontMeta; blob: Blob; face: FontFace }[] = []
  const notImage: string[] = []
  try {
    for (const a of t.assets ?? []) {
      const blob = dataUrlToBlob(a.data)
      if (!(await imageType(blob))) { notImage.push(a.name); continue }
      newAssets.push({ id: a.id, blob, info: await decodeImage(blob) })
      next.assets.push({ id: a.id, name: a.name, mime: a.mime })
    }
    for (const f of t.fonts ?? []) {
      const blob = dataUrlToBlob(f.data)
      const face = new FontFace(f.family, await blob.arrayBuffer())
      await face.load()
      newFonts.push({ meta: f, blob, face })
      next.fonts.push({ family: f.family, name: f.name, mime: f.mime })
    }
  } catch {
    throw new Error('模板檔裡有圖片或字型壞掉了，沒有載入，你原本的模板沒有變')
  }
  if (notImage.length) throw new Error(`模板檔裡的${refused(notImage)}。整個檔案沒有載入，你原本的模板沒有變`)
  return () => track(applyTemplate(at, next, newAssets, newFonts))
}

async function applyTemplate(at: ReturnType<typeof here>, next: Template, newAssets: { id: string; blob: Blob; info: ImageInfo }[], newFonts: { meta: FontMeta; blob: Blob; face: FontFace }[]) {
  at.check()
  await clearTemplateBlobs(at)
  at.check()
  for (const a of newAssets) {
    runtime.assetBlobs.set(a.id, a.blob)
    runtime.assetImages.set(a.id, a.info)
    await at.putBlob(`asset:${a.id}`, a.blob)
    at.check()
  }
  for (const f of newFonts) {
    document.fonts.add(f.face)
    runtime.fontBlobs.set(f.meta.family, f.blob)
    await at.putBlob(`font:${f.meta.family}`, f.blob)
    at.check()
  }
  state.selectedLayerId = ''
  state.overrides = {}
  state.template = next // 圖與字型都就緒才換上，畫面不會看到做到一半的模板
  state.imageVersion++
}

async function clearTemplateBlobs(at: ReturnType<typeof here>) {
  await at.delBlobs([...state.template.assets.map((a) => `asset:${a.id}`), ...state.template.fonts.map((f) => `font:${f.family}`)])
  at.check()
  runtime.assetBlobs.clear()
  runtime.assetImages.clear()
}

// ---------- 活動與自動存檔 ----------
function snapshot(): Meta {
  return JSON.parse(JSON.stringify({
    v: 1, template: state.template, headers: state.headers, rawRows: state.rawRows, awardRows: state.awardRows,
    idColumn: state.idColumn, nameColumn: state.nameColumn, rosterName: state.rosterName, rosterRev: state.rosterRev || undefined,
    sheets: state.sheets, awardPick: state.awardPick, unreadAwardSheet: state.unreadAwardSheet, photoFiles: state.photoFiles, okPhotos: state.okPhotos,
    overrides: state.overrides, currentPersonId: state.currentPersonId, view: state.focus ? 'wall' : state.view, packageProblems: state.packageProblems,
  }))
}
const emptyMeta = (template = emptyTemplate()): Meta => ({
  v: 1, template, headers: [], rawRows: [], awardRows: [], idColumn: null, nameColumn: null, rosterName: '', sheets: [], awardPick: null,
  unreadAwardSheet: '', photoFiles: [], okPhotos: [], overrides: {}, currentPersonId: '', view: 'edit', packageProblems: [],
})
/** 舊版存的少幾個欄位，補齊才好比較 */
const fill = (m: Meta): Meta => ({ ...emptyMeta(), ...m, template: { ...m.template, fonts: m.template.fonts ?? [], medals: m.template.medals ?? [] } })
/** 別人也看得到的部分（正在看誰、看哪個畫面是各分頁自己的） */
const content = ({ currentPersonId: _p, view: _v, ...rest }: Meta) => rest

/** 上次和庫裡對過的內容；null＝這一場還沒讀完，不可以寫 */
let base: Meta | null = null
/** 每開關一次活動加一，做到一半的讀寫發現換場了就作廢 */
let epoch = 0
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('batch-template')
const announce = () => channel?.postMessage(1)

let queue: Promise<unknown> = Promise.resolve()
/** 寫入一個接一個做 */
function inOrder<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn)
  queue = next.catch(() => {})
  return next
}

/** 只換掉真的不一樣的欄位，免得畫面上沒變的東西也重畫 */
function apply(next: Meta, mine: Meta) {
  const keys = ['template', 'headers', 'rawRows', 'awardRows', 'idColumn', 'nameColumn', 'rosterName', 'sheets', 'awardPick', 'unreadAwardSheet', 'photoFiles', 'okPhotos', 'overrides', 'packageProblems'] as const
  let changed = false
  for (const k of keys) {
    if (same(next[k], mine[k])) continue
    ;(state as Record<string, unknown>)[k] = JSON.parse(JSON.stringify(next[k] ?? null))
    changed = true
  }
  state.rosterRev = next.rosterRev ?? ''
  if (changed && !people.value.some((p) => p.id === state.currentPersonId)) state.currentPersonId = people.value[0]?.id ?? ''
}

/**
 * 存檔和「跟上別的分頁」是同一件事：同一筆交易裡讀庫裡現在的內容、和自己的合併、寫回去、套到畫面。
 * 所以不管通知有沒有收到，都不會拿舊內容蓋掉別人的。
 */
export function save(): Promise<void> {
  return inOrder(async () => {
    const id = state.eventId, at = epoch
    if (id === null || !base) return
    try { await writeAndSync(id, at) } catch (e) {
      if (at === epoch) state.saveFailed = true
      throw e
    }
    if (at === epoch) state.saveFailed = false
  })
}

async function writeAndSync(id: string, at: number) {
  let gone = false, shared = false, wrote = false
  let next: Meta | null = null
  await storage.transact(id, async (s) => {
    const there = await storage.exists(s, id)
    const stored = await storage.read<Meta>(s, `${storage.prefixOf(id)}meta`)
    if (at !== epoch || !base) return
    if (!there) { gone = true; return }
    const mine = snapshot()
    const theirs = stored ? fill(stored) : base
    const merged = mergeMeta(base, mine, theirs)
    shared = !same(content(merged), content(theirs))
    if (shared || !same(merged, theirs)) {
      s.put(merged, `${storage.prefixOf(id)}meta`)
      wrote = true
    }
    apply(merged, mine)
    next = { ...merged, currentPersonId: state.currentPersonId, view: mine.view }
  })
  if (at !== epoch) return
  if (gone) return void leave('這場活動已經在另一個分頁刪掉了。')
  if (next) base = next
  const count = wrote && next ? (next as Meta).rawRows.length : undefined
  const name = await touchEntry(id, (e) => { if (count === undefined || e.count === count) return false; e.count = count; return true })
  if (at !== epoch) return
  if (name !== undefined) state.eventName = name
  if (shared) announce()
  await hydrate(at)
}

/** 改清單裡這一場的資料（change 回傳 true 才寫），回傳它的名字 */
function touchEntry(id: string, change: (e: storage.EventEntry) => boolean): Promise<string | undefined> {
  return storage.transactIndex(async (s) => {
    const index = await storage.readIndex(s)
    const entry = index.find((e) => e.id === id)
    if (entry && change(entry)) storage.writeIndex(s, index)
    return entry?.name
  })
}

/** 把畫面上用到、但這個分頁還沒有的圖和字型讀進來（別的分頁放的） */
async function hydrate(at: number) {
  const id = state.eventId ?? ''
  let loaded = false
  const stale = () => at !== epoch
  const load = async (key: string, use: (b: Blob) => Promise<void>) => {
    try {
      const b = await storage.getBlob(id, key)
      if (b && !stale()) { await use(b); loaded = true }
    } catch (e) { console.warn('讀不進來', key, e) }
  }
  for (const a of state.template.assets) {
    if (runtime.assetImages.has(a.id)) continue
    await load(`asset:${a.id}`, async (b) => { const info = await decodeImage(b); if (stale()) return; runtime.assetBlobs.set(a.id, b); runtime.assetImages.set(a.id, info) })
  }
  for (const f of state.template.fonts) {
    if (!runtime.fontBlobs.has(f.family)) await load(`font:${f.family}`, (b) => registerFont(f, b, stale))
  }
  for (const p of state.photoFiles) {
    if (runtime.photoImages.has(p.name) && photoRevs.get(p.name) === p.rev) continue
    await load(`photo:${p.name}`, async (b) => { const info = await decodeImage(b); if (stale()) return; runtime.photoBlobs.set(p.name, b); runtime.photoImages.set(p.name, info); photoRevs.set(p.name, p.rev) })
  }
  if (loaded && at === epoch) state.imageVersion++
}

/** 打開一場活動：全部讀好才放到畫面上 */
async function restore(id: string, at: number): Promise<boolean> {
  const name = await touchEntry(id, (e) => { e.openedAt = Date.now(); return true })
  if (name === undefined || at !== epoch) return false
  const stored = await storage.transact(id, async (s) =>
    (await storage.exists(s, id)) ? { name, meta: await storage.read<Meta>(s, `${storage.prefixOf(id)}meta`) } : null)
  if (!stored || at !== epoch) return false
  const meta = stored.meta ? fill(stored.meta) : emptyMeta()
  state.eventId = id
  state.template = meta.template
  state.photoFiles = meta.photoFiles
  await hydrate(at) // base 還是空的，這段時間不會存檔
  if (at !== epoch) return false
  // 照片本體不見的那幾筆不留
  state.photoFiles = meta.photoFiles.filter((p) => runtime.photoImages.has(p.name))
  state.headers = meta.headers
  state.rawRows = meta.rawRows
  state.awardRows = meta.awardRows
  state.idColumn = meta.idColumn
  state.nameColumn = meta.nameColumn
  state.rosterName = meta.rosterName
  state.rosterRev = meta.rosterRev ?? ''
  state.sheets = meta.sheets ?? []
  state.awardPick = meta.awardPick ?? null
  state.unreadAwardSheet = meta.unreadAwardSheet ?? ''
  state.okPhotos = meta.okPhotos ?? []
  state.overrides = meta.overrides
  state.currentPersonId = meta.currentPersonId
  state.view = meta.view ?? 'edit'
  state.packageProblems = meta.packageProblems ?? []
  state.imageVersion++
  base = JSON.parse(JSON.stringify(meta)) as Meta
  state.eventName = stored.name
  return true
}

function close() {
  epoch++
  base = null
  clearTimeout(saveTimer)
  resetState()
  state.eventId = null
  state.eventName = ''
  state.busy = ''
  state.saveFailed = false
}

export async function refreshEvents() {
  state.events = [...(await storage.listEvents())].sort((a, b) => b.openedAt - a.openedAt)
}

async function leave(notice = '') {
  close()
  state.notice = notice
  await refreshEvents()
}

export async function openEvent(id: string) {
  close()
  const at = epoch
  state.notice = ''
  state.busy = '正在打開活動…'
  let ok = false
  try { ok = await restore(id, at) } catch (e) { console.warn('打開活動失敗', e) }
  if (at !== epoch) return
  state.busy = ''
  if (!ok) await leave('這場活動打不開。')
}

/**
 * 回到「這次是哪一場活動」：先等手上的事做完、把還沒存的存好。
 * 存不進去就留在原地、回傳 false，讓人決定；force＝還是要離開。
 */
export async function leaveEvent(force = false): Promise<boolean> {
  const at = epoch
  while (pending.size) {
    state.busy ||= '正在存檔…'
    await Promise.allSettled([...pending])
  }
  if (at !== epoch) return true // 等的時候已經離開了
  state.busy = '正在存檔…'
  clearTimeout(saveTimer)
  try { await save() } catch (e) {
    console.warn('瀏覽器存不下', e)
    if (!force) { state.busy = ''; return false }
  }
  if (at === epoch) await leave(state.notice)
  return true
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** 開新活動。reuseFrom＝沿用哪一場的版型（名單和照片不帶），null＝不沿用。名稱重複回傳 false */
export async function createEvent(name: string, reuseFrom: string | null): Promise<boolean> {
  const id = uid('ev')
  let template = emptyTemplate()
  const blobs: [string, Blob][] = []
  if (reuseFrom !== null) {
    await storage.transact(reuseFrom, async (s) => {
      const from = storage.prefixOf(reuseFrom)
      const meta = await storage.read<Meta>(s, `${from}meta`)
      if (!meta) return
      template = fill(meta).template
      for (const key of [...template.assets.map((a) => `asset:${a.id}`), ...template.fonts.map((f) => `font:${f.family}`)]) {
        const blob = await storage.read<Blob>(s, from + key)
        if (blob) blobs.push([key, blob])
      }
    })
  }
  const made = await storage.transactIndex(async (s) => {
    const index = await storage.readIndex(s)
    if (index.some((e) => sameName(e.name, name))) return false
    for (const [key, blob] of blobs) s.put(blob, storage.prefixOf(id) + key)
    s.put(emptyMeta(template), `${storage.prefixOf(id)}meta`)
    const now = Date.now()
    storage.writeIndex(s, [...index, { id, name: name.trim(), createdAt: now, openedAt: now, count: 0 }])
    return true
  })
  if (!made) return false
  announce()
  await openEvent(id)
  return true
}

/** 整場刪掉：名單、照片、版型都不留 */
export async function deleteEvent(id: string) {
  await storage.removeEvent(id)
  announce()
  await refreshEvents()
}

let saveTimer: number | undefined
const trySave = () => void save().catch((e) => console.warn('瀏覽器存不下', e))

/** 整個程式只呼叫一次 */
export function startAutosave() {
  watch(
    () => [state.template, state.headers, state.rawRows, state.awardRows, state.idColumn, state.nameColumn, state.photoFiles, state.overrides, state.currentPersonId, state.rosterName, state.sheets, state.awardPick, state.unreadAwardSheet, state.okPhotos, state.view, state.packageProblems],
    () => {
      clearTimeout(saveTimer)
      saveTimer = window.setTimeout(trySave, 400)
    },
    { deep: true },
  )
  // 別的分頁有變：同一場就合併進來，在選活動畫面就更新清單
  if (channel) channel.onmessage = () => { if (state.eventId === null) void refreshEvents(); else trySave() }
  // 切走時先存、切回來時跟上（通知漏掉也補得回來）
  document.addEventListener('visibilitychange', () => { if (state.eventId !== null) trySave(); else if (!document.hidden) void refreshEvents() })
}

/** 「重新開始」：只清掉現在這一場，活動本身和其他場不動 */
export async function clearEvent() {
  clearTimeout(saveTimer)
  const id = state.eventId
  if (id === null) return
  await replaceContent(id, () => { resetState(); return [] })
}

/** 整場內容換掉。清舊的和寫新的是同一筆交易，中途關掉分頁也只會是全舊或全新 */
function replaceContent(id: string, build: () => [string, unknown][]): Promise<void> {
  const at = epoch
  return inOrder(async () => {
    if (at !== epoch) return // 輪到它的時候已經換場了
    const blobs = build()
    const meta = snapshot()
    let done = false
    await storage.transact(id, async (s) => {
      if (!(await storage.exists(s, id))) return
      await storage.deleteEventKeys(s, id)
      for (const [k, v] of blobs) s.put(v, storage.prefixOf(id) + k)
      s.put(meta, `${storage.prefixOf(id)}meta`)
      done = true
    })
    if (!done) return
    await touchEntry(id, (e) => { e.count = meta.rawRows.length; return true })
    if (at === epoch) base = meta
    announce()
  })
}

function resetState() {
  clearTimeout(saveTimer)
  runtime.assetBlobs.clear(); runtime.assetImages.clear()
  runtime.photoBlobs.clear(); runtime.photoImages.clear()
  runtime.fontBlobs.clear()
  photoRevs.clear()
  urlCache.forEach((u) => URL.revokeObjectURL(u))
  urlCache.clear()
  state.template = emptyTemplate()
  state.headers = []; state.rawRows = []; state.awardRows = []
  state.idColumn = null; state.nameColumn = null; state.rosterName = ''; state.rosterRev = ''; state.unreadAwardSheet = ''
  state.sheets = []; state.awardPick = null; state.okPhotos = []
  state.photoFiles = []
  state.overrides = {}
  state.currentPersonId = ''
  state.selectedLayerId = ''
  state.solo = false
  state.focus = false
  state.view = 'edit'
  state.tab = 'layers'
  state.zoom = 0
  state.packageProblems = []
  wallFocus.value = ''
  state.imageVersion++
}

/** 匯出按下去那一刻的內容：之後再放照片、改版型、換場，都不影響這一次 */
export function exportSnapshot() {
  const copy = <T>(v: T) => JSON.parse(JSON.stringify(v)) as T
  const images = new Map(state.template.assets.map((a) => [a.id, runtime.assetImages.get(a.id)]))
  const list = copy(people.value)
  const photos = new Map(list.map((p) => [p.id, assets.photo(p.id)]))
  const medals = new Map(list.flatMap((p) => p.awards).map((a) => [a.name, assets.medal(a.name)]))
  return {
    template: copy(state.template),
    people: list,
    overrides: copy(state.overrides),
    assets: { image: (id: string) => images.get(id), photo: (pid: string) => photos.get(pid), medal: (n: string) => medals.get(n) } as Assets,
  }
}

/**
 * 把整套資料放進來（示範、AI 的整包共用的單一入口）。
 * 先把圖全部解開，確定可以用才換掉舊的；解不開的圖略過，檔名放進回傳的 bad。
 */
export function loadProject(p: Parameters<typeof fillProject>[0]) {
  return track(fillProject(p))
}
async function fillProject(p: {
  template: Template
  assetBlobs: Record<string, Blob>
  roster: ParsedRoster
  rosterName: string
  photos: File[]
  medals?: File[]
}): Promise<{ bad: string[]; saved: boolean }> {
  const id = state.eventId, at = epoch
  if (id === null) throw new Error('還沒選活動')
  const bad: string[] = []
  const open = async (b: Blob, name: string) => {
    try { return await decodeImage(b) } catch { bad.push(name); return null }
  }
  const layerImgs: { id: string; blob: Blob; info: ImageInfo }[] = []
  for (const a of p.template.assets) {
    const info = await open(p.assetBlobs[a.id], a.name)
    if (info) layerImgs.push({ id: a.id, blob: p.assetBlobs[a.id], info })
  }
  const medals: { id: string; file: File; info: ImageInfo }[] = []
  for (const f of p.medals ?? []) {
    const info = await open(f, f.name)
    if (info) medals.push({ id: uid('a'), file: f, info })
  }
  const photos: { file: File; info: ImageInfo }[] = []
  for (const f of p.photos) {
    const info = await open(f, f.name)
    if (info) photos.push({ file: f, info })
  }

  if (at !== epoch) return { bad, saved: true } // 解圖的時候換場了，不可以放進別場
  resetState()
  const ok = new Set(layerImgs.map((a) => a.id))
  p.template.assets = p.template.assets.filter((a) => ok.has(a.id))
  for (const l of p.template.layers) if (l.type === 'image' && l.assetId && !ok.has(l.assetId)) l.assetId = null
  for (const a of layerImgs) { runtime.assetBlobs.set(a.id, a.blob); runtime.assetImages.set(a.id, a.info) }
  p.template.medals ??= []
  for (const m of medals) {
    runtime.assetBlobs.set(m.id, m.file); runtime.assetImages.set(m.id, m.info)
    p.template.assets.push({ id: m.id, name: m.file.name, mime: m.file.type || 'image/png' })
    p.template.medals.push({ id: m.id, file: m.file.name })
  }
  for (const { file: f, info } of photos) {
    runtime.photoBlobs.set(f.name, f); runtime.photoImages.set(f.name, info)
    const rev = uid('p')
    photoRevs.set(f.name, rev)
    state.photoFiles.push({ name: f.name, rev, size: f.size, width: info.width, height: info.height, opaque: imageHasOpaqueEdges(info.source as HTMLImageElement & { width: number; height: number }) })
  }
  applyRoster(p.roster, p.rosterName)
  state.selectedLayerId = ''
  state.template = p.template // 最後才放模板：畫面這時才離開首頁，使用者看到的一定是完整的
  state.imageVersion++

  let saved = true
  try {
    await replaceContent(id, () => [
      ...[...runtime.assetBlobs].map(([id, b]): [string, unknown] => [`asset:${id}`, b]),
      ...[...runtime.photoBlobs].map(([n, b]): [string, unknown] => [`photo:${n}`, b]),
    ])
  } catch (e) {
    console.warn('瀏覽器存不下', e)
    saved = false
    // 舊的已經從畫面上換掉，別留下新舊混在一起的存檔
    if (at === epoch) await replaceContent(id, () => []).catch(() => {})
  }
  return { bad, saved }
}
