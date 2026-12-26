import { expect, test } from '@playwright/test'
import { loadDemoViaUi, makePng, openApp } from './helpers'

const bt = (page: import('@playwright/test').Page, expr: string) => page.evaluate(`(() => { const s = window.__bt.state; return ${expr} })()`)

test('U1 數字欄輸入後點別處就生效、停止輸入也生效；U2 顯示不出現長小數', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('layer-Logo').click()
  const x = page.getByTestId('prop-x').locator('input')
  await x.fill('123')
  await page.getByTestId('props-panel').click({ position: { x: 5, y: 600 } }) // 點別處（失焦）
  expect(await bt(page, 's.template.layers.find(l => l.name === "Logo").x')).toBe(123)
  // 只輸入、不失焦、不按 Enter
  const y = page.getByTestId('prop-y').locator('input')
  await y.click()
  await y.fill('77')
  await expect.poll(() => bt(page, 's.template.layers.find(l => l.name === "Logo").y')).toBe(77)
  // 字級也是
  await page.getByTestId('layer-姓名').click()
  const fs = page.getByTestId('font-size').locator('input')
  await fs.fill('120')
  await expect.poll(() => bt(page, 's.template.layers.find(l => l.name === "姓名").style.fontSize')).toBe(120)
  // 長小數
  await page.evaluate(() => { (window as any).__bt.state.template.layers.find((l: any) => l.name === 'Logo').x = 1382.39999999999 })
  await page.getByTestId('layer-Logo').click()
  await expect(page.getByTestId('prop-x').locator('input')).toHaveValue('1382.4')
})

test('U3 對齊畫面：Logo 靠右＋靠上', async ({ page }) => {
  await loadDemoViaUi(page)
  await page.getByTestId('layer-Logo').click()
  await page.getByTestId('align-right').click()
  await page.getByTestId('align-top').click()
  const l = (await bt(page, 's.template.layers.find(l => l.name === "Logo")')) as any
  expect(l.x + l.width).toBe(1440)
  expect(l.y).toBe(0)
  await page.getByTestId('align-hcenter').click()
  await page.getByTestId('align-vcenter').click()
  const m = (await bt(page, 's.template.layers.find(l => l.name === "Logo")')) as any
  expect(m.x).toBeCloseTo((1440 - m.width) / 2, 0)
  expect(m.y).toBeCloseTo((2160 - m.height) / 2, 0)
  await page.getByTestId('align-right').click()
  await page.getByTestId('align-top').click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/screenshots/U3-對齊畫面.png' })
  // 單人模式：照片框的對齊寫入該人覆寫，不改模板
  await page.getByTestId('layer-人像照片').click()
  const before = JSON.stringify(await bt(page, 's.template.layers.find(l => l.type === "photo")'))
  await page.getByTestId('solo-switch').click()
  await page.getByTestId('align-left').click()
  const ov = (await bt(page, 's.overrides["001"].l_photo')) as any
  expect(ov.dx).toBeLessThan(0)
  expect(JSON.stringify(await bt(page, 's.template.layers.find(l => l.type === "photo")'))).toBe(before)
})

type Page = import('@playwright/test').Page

/** 面板的位置與大小，要等於畫布上那個東西「現在實際」的位置與大小（讀畫布本身，不是讀設定值） */
async function panelMatchesCanvas(page: Page, step: string) {
  await expect(async () => {
    const real = await page.evaluate(() => {
      const w = window as any
      const n = w.Konva.stages[0].findOne('#' + w.__bt.state.selectedLayerId)
      return [n.x(), n.y(), n.width() * n.scaleX(), n.height() * n.scaleY()] as number[]
    })
    const shown: number[] = []
    for (const id of ['prop-x', 'prop-y', 'prop-w', 'prop-h']) shown.push(Number(await page.getByTestId(id).locator('input').inputValue()))
    shown.forEach((v, i) => expect(Math.abs(v - real[i]), `${step}：面板 ${shown.join(',')}／畫布 ${real.join(',')}`).toBeLessThanOrEqual(0.051))
  }).toPass({ timeout: 3000 })
}

test('新增、換圖、拖動、縮放、方向鍵之後，不換選取，面板立刻是畫布上的實際數值', async ({ page }) => {
  await openApp(page)
  await page.getByTestId('start-blank').click()
  const png = (w: number, h: number) => ({ name: `${w}x${h}.png`, mimeType: 'image/png', buffer: makePng(w, h, () => [200, 160, 40, 255]) })
  await page.getByTestId('image-input').setInputFiles(png(600, 400))
  await panelMatchesCanvas(page, '新增圖片')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '換一張圖片' }).click()
  await (await chooser).setFiles(png(300, 700))
  await panelMatchesCanvas(page, '換圖')
  for (const t of ['add-photo', 'add-text', 'add-medal']) {
    await page.getByTestId(t).click()
    await panelMatchesCanvas(page, t)
  }

  // 拖動照片框（獎牌組蓋不到的地方）
  await page.getByTestId('layer-人像照片').click()
  const box = (await page.getByTestId('stage-host').boundingBox())!
  const k = box.width / 1440
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(box.x + x * k, box.y + y * k)
    await page.mouse.down()
    await page.mouse.move(box.x + x * k + dx, box.y + y * k + dy, { steps: 6 })
    await page.mouse.up()
  }
  const x = page.getByTestId('prop-x').locator('input')
  const before = await x.inputValue()
  await drag(720, 500, 37, 23)
  await expect(x).not.toHaveValue(before)
  await panelMatchesCanvas(page, '拖動')
  // 拖右邊中間的把手改寬度
  const w = page.getByTestId('prop-w').locator('input')
  const oldW = await w.inputValue()
  const r = await page.evaluate(() => { const w = window as any; const n = w.Konva.stages[0].findOne('#' + w.__bt.state.selectedLayerId); return { x: n.x() + n.width(), y: n.y() + n.height() / 2 } })
  await drag(r.x, r.y, 31, 0)
  await expect(w).not.toHaveValue(oldW)
  await panelMatchesCanvas(page, '縮放')
  const x2 = await x.inputValue()
  await page.keyboard.press('Shift+ArrowRight')
  await expect(x).not.toHaveValue(x2)
  await panelMatchesCanvas(page, '方向鍵')
  // 「只調這個人」時面板仍顯示共用版型的數字，是目前已知的狀況（待開卡），這裡不檢查
})

const NUMBER_INPUTS = '[data-testid="props-panel"] input[type="number"], [data-testid="props-panel"] .n-input-number input'
const template = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__bt.state.template)))
const numbers = (o: unknown, path = ''): [string, number][] =>
  typeof o === 'number' ? [[path, o]] : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => numbers(v, `${path}.${k}`)) : []

/** 右側面板會出現的所有數字欄：版面大小、文字（含進階）、獎牌組（含備用獎牌） */
async function eachPanel(page: Page, run: (where: string) => Promise<void>) {
  await openApp(page)
  await page.getByTestId('start-blank').click()
  await run('版面大小')
  const openAll = () => page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true }))
  await page.getByTestId('add-text').click()
  await openAll()
  const panel = page.getByTestId('props-panel')
  for (const label of ['描邊', '陰影']) await panel.locator('label', { hasText: label }).getByRole('switch').click()
  await panel.getByTestId('paint-gradient').click()
  await run('文字')
  await page.getByTestId('add-medal').click()
  await openAll()
  await run('獎牌組')
}

test('面板上每一個數字欄：打完點別處就生效、不離開欄位停一下也生效', async ({ page }) => {
  let checked = 0
  await eachPanel(page, async (where) => {
    const inputs = page.locator(NUMBER_INPUTS)
    for (let i = 0; i < (await inputs.count()); i++) {
      const input = inputs.nth(i)
      for (const [how, add] of [['點別處', 3], ['停止輸入', 4]] as const) {
        const old = Number(await input.inputValue())
        const next = old + add
        const before = new Map(numbers(await template(page)))
        const label = `${where} 第 ${i + 1} 欄 ${how}（${old} 改成 ${next}）`
        await input.click()
        await input.fill(String(next))
        if (how === '點別處') await input.blur()
        await expect.poll(async () => numbers(await template(page)).some(([p, v]) => before.get(p) !== v && (Math.abs(v - next) < 0.001 || Math.abs(v * 100 - next) < 0.001)), { message: label, timeout: 2000 }).toBe(true)
        if (how === '停止輸入') await expect(input, `${label}：應該還停在欄位裡`).toBeFocused()
        await input.blur()
      }
      checked++
    }
  })
  expect(checked).toBeGreaterThanOrEqual(25)
})

test('面板上每一個數字欄：就算存的是一長串小數，顯示最多兩位', async ({ page }) => {
  let checked = 0
  await eachPanel(page, async (where) => {
    await page.evaluate(() => {
      const skip = new Set(['fontWeight'])
      const dirty = (o: any) => {
        for (const [k, v] of Object.entries(o)) {
          if (typeof v === 'number' && !skip.has(k)) o[k] = v + 0.00999999999999
          else if (v && typeof v === 'object') dirty(v)
        }
      }
      dirty((window as any).__bt.state.template)
    })
    await page.waitForTimeout(100)
    for (const input of await page.locator(NUMBER_INPUTS).all()) {
      expect(await input.inputValue(), where).toMatch(/^-?\d+(\.\d{1,2})?$/)
      checked++
    }
  })
  expect(checked).toBeGreaterThanOrEqual(25)
})
