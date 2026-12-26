import type { ImageInfo } from './render'

/** 看檔案內容判斷是不是 PNG、JPG、WebP（副檔名和宣告的種類都可能是假的）。不是就回 null */
export async function imageType(blob: Blob): Promise<string | null> {
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  const at = (i: number, sig: string) => [...sig].every((c, k) => b[i + k] === c.charCodeAt(0))
  if (at(0, '\x89PNG')) return 'image/png'
  if (at(0, '\xff\xd8\xff')) return 'image/jpeg'
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp'
  return null
}

/** 把圖片檔解成可以畫上畫布的物件（解一次、重複使用）。所有圖都從這裡進來，只收 PNG、JPG、WebP */
export async function decodeImage(blob: Blob): Promise<ImageInfo> {
  const type = await imageType(blob)
  if (!type) throw new Error('圖片只收 PNG、JPG、WebP')
  const url = URL.createObjectURL(blob.type === type ? blob : new Blob([blob], { type }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight }
  } finally {
    // 解碼後的 <img> 不再需要網址；保留 URL 會佔記憶體
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(blob)
  })
}

export function dataUrlToBlob(url: string): Blob {
  const [head, b64] = url.split(',')
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream'
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
