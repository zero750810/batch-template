/** 模板檔是別人給的檔案：載入前先確認看得懂，壞的或被動過手腳的整份不收，原本的模板不動。 */
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown): v is string => typeof v === 'string'
const list = (v: unknown, ok: (x: Obj) => boolean) => Array.isArray(v) && v.every((x) => isObj(x) && ok(x))

/** 向量圖檔可能帶程式，網站也不會產生它 */
export const isSafeImageType = (mime: string) => !/svg|xml|html|^text\//i.test(mime)
const imageData = (v: unknown) => str(v) && /^data:[^;,]*;base64,/.test(v) && isSafeImageType(v.slice(5, v.indexOf(';')))

function layerOk(l: Obj): boolean {
  if (!str(l.id) || !finite(l.x) || !finite(l.y) || !finite(l.width) || !finite(l.height)) return false
  switch (l.type) {
    case 'image':
    case 'photo': return true
    case 'text': return isObj(l.style) && isObj(l.style.fill)
    case 'medal': return isObj(l.medal) && isObj(l.medal.name) && isObj(l.medal.name.style)
    default: return false
  }
}

export function isUsableTemplate(t: unknown): boolean {
  if (!isObj(t) || !finite(t.width) || !finite(t.height) || (t.width as number) < 1 || (t.height as number) < 1) return false
  return list(t.layers, layerOk)
    && list(t.assets ?? [], (a) => str(a.id) && imageData(a.data))
    && list(t.fonts ?? [], (f) => str(f.family) && str(f.data) && f.data.startsWith('data:'))
    && list(t.medals ?? [], (m) => str(m.id) && str(m.file))
}
