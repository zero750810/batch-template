/**
 * 找出「放得下」的最大字級（整數）。fits 要隨字級變大而由真轉假。
 * 連最小字級都放不下時回傳最小字級並標記 overflow。
 */
export function fitFontSize(start: number, min: number, fits: (size: number) => boolean) {
  const hi = Math.max(1, Math.round(start))
  const lo = Math.max(1, Math.min(Math.round(min), hi))
  if (fits(hi)) return { size: hi, overflow: false }
  if (!fits(lo)) return { size: lo, overflow: true }
  let a = lo
  let b = hi // fits(a) 為真、fits(b) 為假
  while (b - a > 1) {
    const mid = Math.floor((a + b) / 2)
    if (fits(mid)) a = mid
    else b = mid
  }
  return { size: a, overflow: false }
}
