/** 四邊取樣：邊緣所有像素的 alpha 都不透明，就判定照片沒有去背。 */
export function hasOpaqueEdges(data: Uint8ClampedArray | number[], w: number, h: number, threshold = 250): boolean {
  if (w <= 0 || h <= 0) return false
  const a = (x: number, y: number) => data[(y * w + x) * 4 + 3]
  for (let x = 0; x < w; x++) {
    if (a(x, 0) < threshold || a(x, h - 1) < threshold) return false
  }
  for (let y = 0; y < h; y++) {
    if (a(0, y) < threshold || a(w - 1, y) < threshold) return false
  }
  return true
}

/** 瀏覽器端：縮小後取四邊像素判斷（解析度不影響結果） */
export function imageHasOpaqueEdges(img: CanvasImageSource & { width: number; height: number }): boolean {
  const max = 256
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * k))
  const h = Math.max(1, Math.round(img.height * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, w, h)
  return hasOpaqueEdges(ctx.getImageData(0, 0, w, h).data, w, h)
}
