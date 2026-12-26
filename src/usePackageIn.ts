import { useDialog, useMessage } from 'naive-ui'
import { isImageName, isPictureName, refused, isZip, openPackage, PackageError, packageRoot, readZipFiles, type FileMap } from './core/packageZip'
import { guideUrl } from './site'
import { addPhotoFiles, assignPhoto, currentPerson, loadProject, people, photoMatch, readTemplateFile, state, track, withBusy, type PhotosAdded } from './store'

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}

let asking: { destroy: () => void } | undefined // 同時只問一個，後放的為準

/** 放入整包（zip 或資料夾）與拖進畫面的檔案，首頁、上方按鈕、縮圖牆共用 */
export function usePackageIn() {
  const message = useMessage()
  const dialog = useDialog()

  async function copyForAi(text: string) {
    if (await copyText(text)) message.success('已複製，貼給你的 AI 就好')
    else message.error('這個瀏覽器不讓網頁複製，請自己選取文字')
  }

  function fail(e: unknown) {
    console.error(e)
    if (!(e instanceof PackageError)) { message.error('讀取時出了問題，你原本的內容沒有變'); return }
    const forAi = `${e.forAi}\n說明書：${guideUrl}`
    dialog.error({ title: '這包放不進來', content: `${e.message}你原本的內容沒有變。`, positiveText: '複製給 AI 修', negativeText: '關閉', onPositiveClick: () => copyForAi(forAi) })
  }

  async function load(files: FileMap, eventId = state.eventId) {
    // 問「要換嗎」的時候這場被別的分頁刪了，就不要放進別的地方
    if (eventId === null || eventId !== state.eventId) return
    try {
      const done = await track(withBusy('正在打開整包…', async () => {
        const p = await openPackage(files)
        if (eventId !== state.eventId) return null
        const r = await loadProject(p)
        state.packageProblems = [...p.problems, ...r.bad.map((n) => `「${n}」這張圖壞了，打不開，或不是 PNG、JPG、WebP，沒有收`)]
        state.view = 'wall'
        return r
      }))
      if (!done) return
      const { bad, saved } = done
      if (!saved) warnSpace()
      else if (!bad.length) message.success(`已放入 ${people.value.length} 人`)
    } catch (e) { fail(e) }
  }

  /** 已經有內容就先確認，避免蓋掉 */
  function confirmLoad(files: FileMap) {
    asking?.destroy()
    if (!people.value.length && !state.template.layers.length && !state.photoFiles.length && !state.template.medals.length) return load(files)
    const eventId = state.eventId
    asking = dialog.warning({
      title: '換成這一包？',
      content: '目前的版型、名單、照片和微調都會換掉，無法復原。',
      positiveText: '換成這一包',
      negativeText: '先不要',
      onPositiveClick: () => { void load(files, eventId) },
    })
  }

  async function takeFiles(files: FileMap) {
    if (!files.size || state.eventId === null) return
    if (state.busy) return void message.warning('上一個還在處理，請等一下再放')
    try {
      const list = [...files.values()]
      if (list.length === 1 && isZip(list[0])) {
        const eventId = state.eventId
        const inside = await track(withBusy('正在打開整包…', () => readZipFiles(list[0])))
        if (eventId !== state.eventId) return
        return confirmLoad(inside)
      }
      if (packageRoot(files.keys()) !== null) return confirmLoad(files)
      const imgs = list.filter((f) => isPictureName(f.name)) // 不收的種類也走下去，才講得出哪張沒收
      const notTaken = imgs.filter((f) => !isImageName(f.name)).map((f) => f.name)
      if (imgs.length === 1 && state.focus && currentPerson.value) return void givePhoto(currentPerson.value.id, imgs[0])
      if (imgs.length && state.view === 'wall') {
        const r = await addPhotoFiles(imgs)
        reportPhotos(r)
        const lost = new Set(imgs.map((f) => f.name).filter((n) => photoMatch.value.unused.includes(n))).size
        if (lost) message.warning(`${lost} 張照片對不到人，請在那個人的圖下面按「選照片」`, { duration: 6000 })
        return
      }
      if (notTaken.length) return void message.error(refused(notTaken), { duration: 8000, closable: true })
      message.warning(imgs.length ? '圖片請放到左邊對應的框裡' : '這裡要放 AI 做好的整包（zip 檔）', { duration: 5000 })
    } catch (e) { fail(e) }
  }

  function reportPhotos(r: PhotosAdded) {
    if (r.bad.length) message.error(`${r.bad.map((n) => `「${n}」`).join('')}打不開，請換一張${r.count ? '，其他已放入' : ''}。圖片只收 PNG、JPG、WebP`, { duration: 8000, closable: true })
    else if (r.count) message.success(`已放入 ${r.count} 張照片`)
    else message.warning('沒有找到圖片檔，照片請用 PNG、WebP 或 JPG')
    if (r.same.total) message.warning(`${r.same.total} 張照片同名（${r.same.names.join('、')}），只用最後一張`, { duration: 8000, closable: true })
    if (!r.saved) warnSpace()
  }
  const warnSpace = () => message.warning('瀏覽器空間不夠，關掉分頁前請先下載', { duration: 10000, closable: true })

  /** 載入模板檔（上方選單和首頁共用）：整份檢查過才問要不要換 */
  async function loadTemplateFile(f: File) {
    const fail = (e: unknown) => message.error((e as Error).message, { duration: 8000, closable: true })
    try {
      const apply = await track(withBusy('正在檢查模板檔…', async () => readTemplateFile(await f.text())))
      const go = async () => {
        try { await withBusy('正在載入模板檔…', apply); message.success('已載入模板檔') } catch (e) { fail(e) }
      }
      if (!state.template.layers.length && !state.template.medals.length) return await go()
      asking?.destroy()
      // 亮起來的是安全的那顆
      asking = dialog.warning({
        title: '換成這個模板檔？',
        content: '這一場的版型、獎牌圖和單人微調都會換掉，無法復原。名單和照片不變。想留著現在的版型，先按「下載模板檔」。',
        positiveText: '先不要',
        negativeText: '換掉',
        onNegativeClick: () => { void go() },
      })
    } catch (e) { fail(e) }
  }

  /** 替某個人選照片 */
  async function givePhoto(personId: string, f: File | undefined) {
    if (!f) return
    if (!isImageName(f.name)) return void message.error(refused([f.name]))
    try { if (!(await assignPhoto(personId, f)).saved) warnSpace() } catch (e) { console.error(e); message.error('這張照片打不開，請換一張') }
  }

  const takeList = (list: FileList | File[]) => takeFiles(new Map([...list].map((f) => [f.name, f])))
  return { takeFiles, takeList, copyForAi, givePhoto, reportPhotos, loadTemplateFile }
}
