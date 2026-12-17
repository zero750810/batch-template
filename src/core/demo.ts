/**
 * 示範素材：全部用程式畫出來（深金咖啡漸層背景＋光束、金色彩帶前景、假活動名、假 Logo、人像剪影），
 * 不含任何真人照片或真實品牌。
 */
import { defaultSlots, defaultTextStyle } from './defaults'
import { demoSheets } from './demo-roster'
import { parseSheets } from './roster'
import type { Layer, Paint, Template, TextLayer } from './types'
import { loadProject, withBusy } from '../store'

const W = 1440
const H = 2160

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('無法產生圖片'))), type, q))

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, 'rgba(255,248,215,0.95)')
  g.addColorStop(0.25, 'rgba(255,225,150,0.45)')
  g.addColorStop(1, 'rgba(255,200,100,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,250,225,0.95)'
  ctx.beginPath()
  const long = r * 1.1, short = r * 0.08
  ctx.moveTo(x, y - long)
  ctx.quadraticCurveTo(x + short, y - short, x + long, y)
  ctx.quadraticCurveTo(x + short, y + short, x, y + long)
  ctx.quadraticCurveTo(x - short, y + short, x - long, y)
  ctx.quadraticCurveTo(x - short, y - short, x, y - long)
  ctx.fill()
}

function drawBackground(): HTMLCanvasElement {
  const [c, ctx] = canvas(W, H)
  const rand = rng(7)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#c98425')
  g.addColorStop(0.3, '#92521a')
  g.addColorStop(0.62, '#4f2b0f')
  g.addColorStop(1, '#1a0e06')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,225,160,0.07)' : 'rgba(0,0,0,0.10)'
    ctx.fillRect(i * 90, 0, 90, H)
  }
  const glow = ctx.createRadialGradient(720, 520, 0, 720, 520, 950)
  glow.addColorStop(0, 'rgba(255,205,120,0.42)')
  glow.addColorStop(1, 'rgba(255,205,120,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  // 光束
  ctx.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    const x = rand() * W
    const y0 = rand() * 400
    const len = 220 + rand() * 800
    const lg = ctx.createLinearGradient(0, y0, 0, y0 + len)
    lg.addColorStop(0, 'rgba(255,236,170,0)')
    lg.addColorStop(0.15, 'rgba(255,236,170,0.85)')
    lg.addColorStop(1, 'rgba(255,200,100,0)')
    ctx.strokeStyle = lg
    ctx.lineWidth = 3 + rand() * 9
    ctx.shadowColor = 'rgba(255,214,120,0.9)'
    ctx.shadowBlur = 16
    ctx.beginPath()
    ctx.moveTo(x, y0)
    ctx.lineTo(x, y0 + len)
    ctx.stroke()
  }
  ctx.shadowBlur = 0
  for (let i = 0; i < 46; i++) star(ctx, rand() * W, rand() * 1500, 8 + rand() * rand() * 70)
  return c
}

function ribbonPoint(t: number) {
  // 三次貝茲曲線：左側偏高、中間下沉、右側爬升
  const p = [[-20, 1040], [420, 1140], [760, 1420], [1460, 1010]]
  const u = 1 - t
  const x = u ** 3 * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t ** 3 * p[3][0]
  const y = u ** 3 * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t ** 3 * p[3][1]
  return { x, y }
}

function band(ctx: CanvasRenderingContext2D, o1: number, o2: number, fill: CanvasGradient | string) {
  ctx.beginPath()
  const n = 80
  for (let i = 0; i <= n; i++) {
    const { x, y } = ribbonPoint(i / n)
    i ? ctx.lineTo(x, y + o1) : ctx.moveTo(x, y + o1)
  }
  for (let i = n; i >= 0; i--) {
    const { x, y } = ribbonPoint(i / n)
    ctx.lineTo(x, y + o2)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function drawForeground(): HTMLCanvasElement {
  const [c, ctx] = canvas(W, H)
  const dark = ctx.createLinearGradient(0, 1100, 0, H)
  dark.addColorStop(0, '#5d3a18')
  dark.addColorStop(0.35, '#3a210e')
  dark.addColorStop(1, '#170b04')
  // 彩帶下方的深咖啡色區塊（蓋住人像多出來的部分）
  ctx.beginPath()
  for (let i = 0; i <= 80; i++) {
    const { x, y } = ribbonPoint(i / 80)
    i ? ctx.lineTo(x, y + 60) : ctx.moveTo(x, y + 60)
  }
  ctx.lineTo(W + 20, H)
  ctx.lineTo(-20, H)
  ctx.closePath()
  ctx.fillStyle = dark
  ctx.fill()
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,225,160,0.035)' : 'rgba(0,0,0,0.06)'
    ctx.fillRect(i * 90, 1300, 90, H - 1300)
  }
  const gold = ctx.createLinearGradient(0, 0, W, 0)
  gold.addColorStop(0, '#fff1a6')
  gold.addColorStop(0.35, '#d9a12c')
  gold.addColorStop(0.7, '#fff3b8')
  gold.addColorStop(1, '#e5b54a')
  band(ctx, 0, 70, gold)
  const gold2 = ctx.createLinearGradient(0, 0, W, 0)
  gold2.addColorStop(0, '#b07a1c')
  gold2.addColorStop(0.5, '#f4d676')
  gold2.addColorStop(1, '#a56f16')
  band(ctx, 78, 96, gold2)
  for (let k = 0; k < 7; k++) band(ctx, 104 + k * 9, 106 + k * 9, 'rgba(244,214,118,0.55)')
  band(ctx, -26, -24, 'rgba(255,248,220,0.75)')
  ctx.shadowColor = 'rgba(255,224,140,0.9)'
  ctx.shadowBlur = 24
  const rand = rng(11)
  for (let i = 0; i < 6; i++) {
    const { x, y } = ribbonPoint(0.15 + rand() * 0.8)
    star(ctx, x, y + 40, 20 + rand() * 30)
  }
  return c
}

async function drawTitle(): Promise<HTMLCanvasElement> {
  const [c, ctx] = canvas(580, 190)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = '900 40px "Noto Sans TC"'
  const g = ctx.createLinearGradient(0, 0, 0, 190)
  g.addColorStop(0, '#fff6cf')
  g.addColorStop(1, '#e3a93a')
  ctx.fillStyle = g
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '12px'
  ctx.fillText('2026', 12, 52)
  ctx.font = '900 92px "Noto Sans TC"'
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '2px'
  ctx.lineWidth = 8
  ctx.strokeStyle = 'rgba(40,20,5,0.85)'
  ctx.lineJoin = 'round'
  ctx.strokeText('年度頒獎典禮', 8, 150)
  ctx.fillText('年度頒獎典禮', 8, 150)
  return c
}

async function drawLogo(): Promise<HTMLCanvasElement> {
  const [c, ctx] = canvas(260, 220)
  ctx.strokeStyle = '#fff6d8'
  ctx.lineWidth = 9
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(60, 100); ctx.lineTo(60, 50); ctx.lineTo(105, 78); ctx.lineTo(130, 28); ctx.lineTo(155, 78); ctx.lineTo(200, 50); ctx.lineTo(200, 100)
  ctx.closePath()
  ctx.stroke()
  ctx.fillStyle = '#fff6d8'
  ctx.beginPath(); ctx.arc(130, 14, 8, 0, Math.PI * 2); ctx.fill()
  ctx.fillRect(56, 116, 148, 8)
  ctx.font = '900 62px "Noto Sans TC"'
  ctx.textAlign = 'center'
  ctx.fillText('示範公司', 130, 188)
  return c
}

const SKINS = ['#f1cba6', '#e6b68c', '#d4a070', '#f5d6ba']
const SUITS = ['#22262e', '#303642', '#1f2b3d', '#3b2d2d', '#27382f', '#3a2f46']
const HAIRS = ['#1b1511', '#3a2418', '#5a3a22', '#141414', '#6b4a2c', '#2a1c14']

function drawSilhouette(i: number): HTMLCanvasElement {
  const w = 1000, h = 1200
  const [c, ctx] = canvas(w, h)
  const skin = SKINS[i % SKINS.length]
  const suit = SUITS[i % SUITS.length]
  const hair = HAIRS[(i * 5) % HAIRS.length]
  const v = i % 6
  const cx = 500
  const path = (d: string, fill: string | CanvasGradient) => { ctx.fillStyle = fill; ctx.fill(new Path2D(d)) }
  const hairFill = (() => { const g = ctx.createLinearGradient(0, 240, 0, 700); g.addColorStop(0, hair); g.addColorStop(1, hair); return g })()

  // 長髮、鮑伯頭、髮髻的後半部（在身體後面或肩上）
  if (v === 3) { ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(cx, 235, 74, 0, Math.PI * 2); ctx.fill() }
  if (v === 5) {
    ctx.fillStyle = hair
    for (let k = 0; k <= 14; k++) {
      const a = Math.PI + (k / 14) * Math.PI
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 185, 470 + Math.sin(a) * 215, 52, 0, Math.PI * 2); ctx.fill()
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(cx + sx * 190, 500 + k * 55, 48, 0, Math.PI * 2); ctx.fill() }
  }
  // 身體：肩膀曲線連到脖子
  const sg = ctx.createLinearGradient(0, 800, 0, h)
  sg.addColorStop(0, suit); sg.addColorStop(1, '#0c0e12')
  path('M20,1200 C20,1000 150,880 380,832 Q500,800 620,832 C850,880 980,1000 980,1200 Z', sg)
  // 脖子（上方被下巴遮住，下方漸暗像陰影）
  const ng = ctx.createLinearGradient(0, 660, 0, 840)
  ng.addColorStop(0, '#b98a64'); ng.addColorStop(0.35, skin); ng.addColorStop(1, skin)
  path('M448,640 L552,640 L552,808 Q500,868 448,808 Z', ng)
  // 襯衫領與西裝翻領
  path('M430,822 Q500,905 570,822 L552,806 Q500,862 448,806 Z', '#f2efe7')
  path('M430,822 Q500,905 570,822 L500,950 Z', '#f2efe7')
  path('M425,818 L500,952 L440,1030 Q330,930 372,852 Z', 'rgba(255,255,255,0.07)')
  path('M575,818 L500,952 L560,1030 Q670,930 628,852 Z', 'rgba(255,255,255,0.07)')
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3
  ctx.stroke(new Path2D('M425,818 L500,952 L440,1030')); ctx.stroke(new Path2D('M575,818 L500,952 L560,1030'))
  if (v % 2 === 0) path('M482,935 L518,935 L528,1010 L500,1040 L472,1010 Z', '#7a1f2b')
  // 長髮／鮑伯（落在肩上，頭的後面）
  if (v === 1) path('M330,500 C300,300 400,238 500,238 C610,238 700,300 670,500 C690,640 700,760 690,830 C600,860 400,860 310,830 C300,760 310,640 330,500 Z', hair)
  if (v === 2) path('M325,520 C300,310 400,250 500,250 C610,250 700,310 675,520 C680,600 672,650 640,668 L360,668 C328,650 320,600 325,520 Z', hair)
  // 頭與耳朵
  const hg = ctx.createRadialGradient(cx - 50, 450, 20, cx, 500, 250)
  hg.addColorStop(0, skin); hg.addColorStop(1, '#c9966c')
  ctx.fillStyle = skin
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + sx * 162, 525, 22, 44, 0, 0, Math.PI * 2); ctx.fill() }
  path('M500,296 C612,296 668,390 664,500 C660,614 600,696 500,696 C400,696 340,614 336,500 C332,390 388,296 500,296 Z', hg)
  // 前髮
  const front: Record<number, string> = {
    0: 'M334,500 C318,330 400,268 500,266 C612,264 688,332 666,500 C656,432 640,392 598,366 C540,398 432,384 392,356 C358,388 342,436 334,500 Z',
    1: 'M336,490 C326,330 420,278 500,278 C600,278 674,330 664,490 C642,404 590,360 534,350 C470,402 392,424 336,490 Z',
    2: 'M336,474 C332,340 420,288 500,288 C580,288 668,340 664,474 C622,402 560,376 500,376 C440,376 378,402 336,474 Z',
    3: 'M338,484 C328,340 410,288 500,288 C590,288 672,340 662,484 C642,402 580,362 500,362 C420,362 358,402 338,484 Z',
    4: 'M336,500 C334,420 356,374 392,360 C372,420 368,470 374,530 Z M664,500 C666,420 644,374 608,360 C628,420 632,470 626,530 Z',
    5: 'M346,470 C346,350 420,304 500,304 C580,304 654,350 654,470 C630,400 580,372 500,372 C420,372 370,400 346,470 Z',
  }
  path(front[v], hairFill)
  if (v === 4) path('M352,566 C362,664 440,712 500,712 C560,712 638,664 648,566 C622,636 562,658 500,658 C438,658 378,636 352,566 Z', hair)
  return c
}

const style = (over: Parameters<typeof defaultTextStyle>[0]) => defaultTextStyle(over)
const goldPaint = (from: string, to: string, angle = 90): Paint => ({ kind: 'gradient', from, to, angle })

export interface DemoOptions { count?: number }

export function loadDemo(opts: DemoOptions = {}) {
  return withBusy('正在準備示範…', () => loadDemoInner(opts))
}

async function loadDemoInner(opts: DemoOptions) {
  const count = opts.count ?? 12
  await Promise.all([
    document.fonts.load('900 80px "Noto Sans TC"', '2026年度頒獎典禮示範公司台北高雄晨光事業部'),
    document.fonts.load('700 80px "Noto Sans TC"', '示範'),
  ])
  const [bg, fg, title, logo] = await Promise.all([
    toBlob(drawBackground(), 'image/jpeg', 0.92),
    toBlob(drawForeground(), 'image/png'),
    drawTitle().then((c) => toBlob(c, 'image/png')),
    drawLogo().then((c) => toBlob(c, 'image/png')),
  ])
  const assetBlobs: Record<string, Blob> = { bg, fg, title, logo }
  const sil = await Promise.all(Array.from({ length: 12 }, (_, i) => toBlob(drawSilhouette(i), 'image/png')))

  const img = (id: string, name: string, x: number, y: number, w: number, h: number, assetId: string, locked = false): Layer => ({ id, type: 'image', name, assetId, x, y, width: w, height: h, rotation: 0, visible: true, locked })
  const infoStyle = (extra: Partial<ReturnType<typeof defaultTextStyle>> = {}) => style({
    fontWeight: 900, fontSize: 82, minFontSize: 36, align: 'right', letterSpacing: 4,
    fill: goldPaint('#fff3bf', '#eabf5c'),
    shadow: { color: 'rgba(0,0,0,0.45)', blur: 10, offsetX: 0, offsetY: 4 },
    ...extra,
  })
  const info = (id: string, name: string, bind: string, y: number): TextLayer => ({
    id, type: 'text', name, text: '', bind, x: 40, y, width: 540, height: 100, rotation: 0, visible: true, locked: false, style: infoStyle(),
  })
  const slots = defaultSlots()
  const template: Template = {
    width: W, height: H, fonts: [],
    assets: [
      { id: 'bg', name: '背景', mime: 'image/jpeg' },
      { id: 'fg', name: '前景彩帶', mime: 'image/png' },
      { id: 'title', name: '活動名', mime: 'image/png' },
      { id: 'logo', name: 'Logo', mime: 'image/png' },
    ],
    layers: [
      img('l_bg', '背景', 0, 0, W, H, 'bg', true),
      { id: 'l_photo', type: 'photo', name: '人像照片', x: 170, y: 150, width: 1100, height: 1250, rotation: 0, visible: true, locked: false },
      img('l_fg', '前景彩帶', 0, 0, W, H, 'fg', true),
      img('l_title', '活動名', 40, 40, 580, 190, 'title'),
      img('l_logo', 'Logo', 1140, 40, 260, 220, 'logo'),
      info('l_region', '地區', '地區', 1380),
      info('l_dept', '事業部', '事業部', 1482),
      info('l_job', '職稱', '職稱', 1584),
      {
        id: 'l_name', type: 'text', name: '姓名', text: '', bind: '姓名', x: 610, y: 1450, width: 800, height: 250, rotation: 0, visible: true, locked: false,
        style: style({ fontWeight: 900, fontSize: 230, minFontSize: 90, align: 'center', fill: goldPaint('#fff7c9', '#e2a52f', 75), shadow: { color: 'rgba(0,0,0,0.5)', blur: 14, offsetX: 0, offsetY: 6 } }),
      },
      {
        id: 'l_medal', type: 'medal', name: '獎牌組', x: 25, y: 1712, width: 1390, height: 430, rotation: 0, visible: true, locked: false,
        maxPerRow: 5, gap: 22, maxSize: 560, medal: { bgAssetId: null, width: 300, height: 210, ...slots },
      },
    ],
  }
  const roster = parseSheets(demoSheets(count))
  const photos = roster.rows.map((r, i) => new File([sil[i % sil.length]], `${r['編號']}-${r['姓名']}.png`, { type: 'image/png' }))
  await loadProject({ template, assetBlobs, roster, rosterName: '示範名單', photos })
}
