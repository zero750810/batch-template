/** 模板檔裡的版型合不合格。純函式：欄位的種類不對就整份不收，才不會換上去之後網頁壞掉。 */
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const nums = (o: Obj, keys: string[]) => keys.every((k) => isNum(o[k]))
const oneOf = (v: unknown, list: unknown[]) => list.includes(v)
const unique = (list: unknown[]) => new Set(list).size === list.length

const isPaint = (p: unknown) => isObj(p) && (p.kind === 'solid' ? isStr(p.color) : p.kind === 'gradient' && isStr(p.from) && isStr(p.to) && isNum(p.angle))
const isStroke = (s: unknown) => s === null || (isObj(s) && isStr(s.color) && isNum(s.width))
const isShadow = (s: unknown) => s === null || (isObj(s) && isStr(s.color) && nums(s, ['blur', 'offsetX', 'offsetY']))
const isStyle = (s: unknown) => isObj(s) && isStr(s.fontFamily) && oneOf(s.fontWeight, [400, 700, 900])
  && nums(s, ['fontSize', 'minFontSize', 'letterSpacing', 'lineHeight']) && isPaint(s.fill) && isStroke(s.stroke) && isShadow(s.shadow)
  && oneOf(s.align, ['left', 'center', 'right']) && oneOf(s.valign, ['top', 'middle', 'bottom']) && typeof s.vertical === 'boolean'
const isSlot = (s: unknown) => isObj(s) && nums(s, ['cx', 'cy', 'w', 'h']) && isStyle(s.style) && (s.plate === null || isStr(s.plate))

function isLayer(l: unknown): boolean {
  if (!isObj(l) || !isStr(l.id) || !l.id || !isStr(l.name) || typeof l.visible !== 'boolean' || typeof l.locked !== 'boolean') return false
  if (!nums(l, ['x', 'y', 'width', 'height', 'rotation'])) return false
  switch (l.type) {
    case 'image': return l.assetId === null || isStr(l.assetId)
    case 'photo': return true
    case 'text': return isStr(l.text) && (l.bind === null || isStr(l.bind)) && isStyle(l.style)
    case 'medal': return nums(l, ['maxPerRow', 'gap', 'maxHeight']) && (l.maxPerRow as number) >= 1
      && isObj(l.medal) && nums(l.medal, ['width', 'height']) && isSlot(l.medal.name)
    default: return false
  }
}

const listOf = (v: unknown, ok: (x: Obj) => boolean) => v === undefined || (Array.isArray(v) && v.every((x) => isObj(x) && ok(x)))

/** 模板檔的 template 欄位合格回傳 true。圖片和字型本體另外解開檢查 */
export function isTemplate(t: unknown): boolean {
  if (!isObj(t) || !isNum(t.width) || !isNum(t.height) || t.width < 1 || t.height < 1) return false
  if (!Array.isArray(t.layers) || !t.layers.every(isLayer) || !unique(t.layers.map((l) => (l as Obj).id))) return false
  return listOf(t.assets, (a) => isStr(a.id) && isStr(a.name) && isStr(a.data))
    && listOf(t.fonts, (f) => isStr(f.family) && isStr(f.name) && isStr(f.data))
    && listOf(t.medals, (m) => isStr(m.id) && isStr(m.file))
}
