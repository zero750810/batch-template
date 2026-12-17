import type { BoxOverride } from './types'

export interface Box { x: number; y: number; width: number; height: number }
/** 縮放的錨點：照片以「底部中央」為準（人像貼著下緣），獎牌區以中心為準 */
export type Anchor = 'bottom-center' | 'center'

const anchorY = (b: Box, a: Anchor) => (a === 'bottom-center' ? b.height : b.height / 2)

export const NO_OVERRIDE: BoxOverride = { dx: 0, dy: 0, scale: 1 }

/** 把單人覆寫（位移、縮放）套到模板的框上，得到這個人實際的框。 */
export function effectiveBox(base: Box, ov: BoxOverride | undefined, anchor: Anchor): Box {
  if (!ov) return base
  const s = ov.scale
  const ay = anchorY(base, anchor)
  const ax = base.x + base.width / 2 + ov.dx
  const ayAbs = base.y + ay + ov.dy
  const width = base.width * s
  const height = base.height * s
  return { x: ax - width / 2, y: ayAbs - ay * s, width, height }
}

/** 反向：使用者在畫布上拖拉出新的框，換算回單人覆寫。 */
export function boxToOverride(base: Box, next: Box, anchor: Anchor): BoxOverride {
  const s = base.width > 0 ? next.width / base.width : 1
  const ay = anchorY(base, anchor)
  const ax = base.x + base.width / 2
  const ayAbs = base.y + ay
  return {
    scale: s,
    dx: next.x + next.width / 2 - ax,
    dy: next.y + ay * s - ayAbs,
  }
}

/** 反向的反向：這個人已有覆寫時，在畫布上改了「實際的框」，換算回要存進模板的框。 */
export function baseFromEffective(next: Box, ov: BoxOverride, anchor: Anchor): Box {
  const s = ov.scale || 1
  const width = next.width / s
  const height = next.height / s
  const ay = anchorY({ x: 0, y: 0, width, height }, anchor)
  const cx = next.x + next.width / 2 - ov.dx
  const anchorAbsY = (anchor === 'bottom-center' ? next.y + next.height : next.y + next.height / 2) - ov.dy
  return { x: cx - width / 2, y: anchorAbsY - ay, width, height }
}
