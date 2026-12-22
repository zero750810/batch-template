/** 正式網址：在自己電腦上開發時，給 AI 的那句話也要用這個，AI 才連得到 */
export const SITE_URL = 'https://batch-template.zero0810.workers.dev'

const local = typeof location === 'undefined' || !location.hostname.includes('.') || /^[\d.]+$/.test(location.hostname)
export const guideUrl = `${local ? SITE_URL : location.origin}/ai`
export const AI_PROMPT = `請打開 ${guideUrl} 讀完裡面的說明書，然後照著一步一步帶我，把每人一張的圖需要的東西準備好。`
