/** 模板與名單的資料結構（全部可直接序列化成 JSON，不含圖片本體）。 */

export type Paint =
  | { kind: 'solid'; color: string }
  | { kind: 'gradient'; from: string; to: string; angle: number }

export interface Stroke { color: string; width: number }
export interface Shadow { color: string; blur: number; offsetX: number; offsetY: number }

export interface TextStyle {
  fontFamily: string
  fontWeight: 400 | 700 | 900
  fontSize: number
  /** 文字放不下時最多縮到這個字級 */
  minFontSize: number
  fill: Paint
  stroke: Stroke | null
  shadow: Shadow | null
  align: 'left' | 'center' | 'right'
  valign: 'top' | 'middle' | 'bottom'
  letterSpacing: number
  lineHeight: number
  vertical: boolean
}

interface LayerBase {
  id: string
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  visible: boolean
  locked: boolean
}

export interface ImageLayer extends LayerBase { type: 'image'; assetId: string | null }
export interface PhotoLayer extends LayerBase { type: 'photo' }
export interface TextLayer extends LayerBase {
  type: 'text'
  text: string
  /** 綁名單欄位；null 表示用上面的固定文字 */
  bind: string | null
  style: TextStyle
}

/** 獎牌上的一個文字槽，位置與大小是相對獎牌設計尺寸的比例（0～1，中心點） */
export interface SlotSpec {
  cx: number
  cy: number
  w: number
  h: number
  style: TextStyle
  /** 文字底板顏色（小標籤用）；null 表示不畫 */
  plate: string | null
}

/** 備用獎牌：找不到獎牌圖時，用內建的圓角膠囊底畫出獎項名稱（單行） */
export interface MedalSpec {
  /** 備用獎牌的設計尺寸（決定長寬比） */
  width: number
  height: number
  name: SlotSpec
}

export interface MedalLayer extends LayerBase {
  type: 'medal'
  maxPerRow: number
  gap: number
  /** 單顆獎牌最大高度（模板像素）；同一組獎牌統一高度 */
  maxHeight: number
  medal: MedalSpec
}

export type Layer = ImageLayer | PhotoLayer | TextLayer | MedalLayer
export type LayerType = Layer['type']

export interface AssetMeta { id: string; name: string; mime: string }
export interface MedalMeta { id: string; file: string }
export interface FontMeta { family: string; name: string; mime: string }

export interface Template {
  width: number
  height: number
  /** 由下到上 */
  layers: Layer[]
  assets: AssetMeta[]
  fonts: FontMeta[]
  /** 獎牌圖庫：檔名（去副檔名）＝獎項名稱；圖片本體存在 assets（以 id 對應） */
  medals: MedalMeta[]
}

export interface Award { name: string }

export interface Person {
  id: string
  name: string
  /** 名單所有欄位（含編號、姓名），文字圖層用欄名取值 */
  fields: Record<string, string>
  awards: Award[]
  /** 名單有編號欄，但這一列的編號是空白（編號暫用「第N列」） */
  idBlank?: boolean
  /** 名單上有別人用同一個編號（第二個以後的 id 會加上「(2)」，才不會共用照片和微調） */
  idDup?: boolean
}

/** 單人微調：相對於模板的位移與縮放 */
export interface BoxOverride { dx: number; dy: number; scale: number }
export type PersonOverrides = Record<string, BoxOverride> // key = 圖層 id

export const BUILTIN_FONTS = [
  { family: 'Noto Sans TC', label: '思源黑體（內建）' },
  { family: 'Noto Serif TC', label: '思源宋體（內建）' },
] as const
