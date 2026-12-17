/**
 * 示範素材：全部用程式畫出來（深金咖啡漸層背景＋光束、金色彩帶前景、假活動名、假 Logo、人像剪影），
 * 不含任何真人照片或真實品牌。
 */
import { defaultSlots, defaultTextStyle } from './defaults'
import { demoSheets } from './demo-roster'
import { parseSheets } from './roster'
import type { Layer, Paint, Template, TextLayer } from './types'
import { loadProject } from '../store'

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
  const hairBack = () => {
    ctx.fillStyle = hair
    if (v === 1) { ctx.beginPath(); ctx.ellipse(cx, 470, 215, 300, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - 215, 470, 430, 330) }
    if (v === 2) { ctx.beginPath(); ctx.ellipse(cx, 480, 205, 250, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - 205, 470, 410, 140) }
    if (v === 3) { ctx.beginPath(); ctx.arc(cx, 200, 88, 0, Math.PI * 2); ctx.fill() }
    if (v === 5) { for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 170, 440 + Math.sin(a) * 200, 62, 0, Math.PI * 2); ctx.fill() } }
  }
  hairBack()
  // 肩膀與西裝
  const sg = ctx.createLinearGradient(0, 780, 0, h)
  sg.addColorStop(0, suit)
  sg.addColorStop(1, '#0d0f13')
  ctx.fillStyle = sg
  ctx.beginPath()
  ctx.moveTo(30, h)
  ctx.bezierCurveTo(30, 930, 170, 840, 360, 800)
  ctx.lineTo(640, 800)
  ctx.bezierCurveTo(830, 840, 970, 930, 970, h)
  ctx.closePath()
  ctx.fill()
  // 脖子與領口
  ctx.fillStyle = skin
  ctx.fillRect(cx - 62, 680, 124, 150)
  ctx.beginPath(); ctx.moveTo(cx - 62, 790); ctx.lineTo(cx, 900); ctx.lineTo(cx + 62, 790); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#f4f1ea'
  ctx.beginPath(); ctx.moveTo(cx - 90, 800); ctx.lineTo(cx - 12, 905); ctx.lineTo(cx - 62, 960); ctx.lineTo(cx - 150, 860); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.moveTo(cx + 90, 800); ctx.lineTo(cx + 12, 905); ctx.lineTo(cx + 62, 960); ctx.lineTo(cx + 150, 860); ctx.closePath(); ctx.fill()
  if (v % 2 === 0) {
    ctx.fillStyle = '#7a1f2b'
    ctx.beginPath(); ctx.moveTo(cx - 22, 905); ctx.lineTo(cx + 22, 905); ctx.lineTo(cx + 30, 1080); ctx.lineTo(cx, 1110); ctx.lineTo(cx - 30, 1080); ctx.closePath(); ctx.fill()
  }
  // 頭
  const hg = ctx.createRadialGradient(cx - 40, 420, 20, cx, 480, 230)
  hg.addColorStop(0, skin)
  hg.addColorStop(1, '#c9966c')
  ctx.fillStyle = hg
  ctx.beginPath(); ctx.ellipse(cx, 480, 152, 192, 0, 0, Math.PI * 2); ctx.fill()
  // 前髮
  ctx.fillStyle = hair
  if (v === 0 || v === 4) { ctx.beginPath(); ctx.ellipse(cx, 360, 160, 120, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - 160, 340, 320, 40) }
  if (v === 1 || v === 2) { ctx.beginPath(); ctx.ellipse(cx, 380, 160, 110, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(cx - 160, 380); ctx.quadraticCurveTo(cx - 20, 290, cx + 150, 400); ctx.lineTo(cx + 160, 380); ctx.lineTo(cx - 160, 380); ctx.fill() }
  if (v === 3) { ctx.beginPath(); ctx.ellipse(cx, 372, 158, 100, 0, Math.PI, Math.PI * 2); ctx.fill() }
  if (v === 5) { ctx.beginPath(); ctx.ellipse(cx, 345, 150, 80, 0, Math.PI, Math.PI * 2); ctx.fill() }
  if (v === 4) {
    ctx.save()
    ctx.beginPath(); ctx.ellipse(cx, 480, 152, 192, 0, 0, Math.PI * 2); ctx.clip()
    ctx.globalAlpha = 0.2; ctx.fillStyle = hair; ctx.fillRect(cx - 160, 560, 320, 140)
    ctx.restore()
  }
  return c
}

const style = (over: Parameters<typeof defaultTextStyle>[0]) => defaultTextStyle(over)
const goldPaint = (from: string, to: string, angle = 90): Paint => ({ kind: 'gradient', from, to, angle })

export interface DemoOptions { count?: number }

export async function loadDemo(opts: DemoOptions = {}) {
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
