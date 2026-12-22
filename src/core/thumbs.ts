import Konva from 'konva'
import { renderPerson, type Assets } from './render'
import type { Person, PersonOverrides, Template } from './types'

/** 縮圖牆用的小圖。畫法和編輯器、匯出同一套（renderPerson），只是縮小畫。 */
export class ThumbRenderer {
  private stage = new Konva.Stage({ container: document.createElement('div'), width: 10, height: 10 })
  private layer = new Konva.Layer({ listening: false })

  constructor() { this.stage.add(this.layer) }

  render(template: Template, person: Person, assets: Assets, ov: PersonOverrides | undefined, width: number): Promise<Blob | null> {
    const k = width / template.width
    this.stage.size({ width, height: Math.round(template.height * k) })
    this.layer.getCanvas().setPixelRatio(1)
    ;(this.layer.getContext()._context as CanvasRenderingContext2D).imageSmoothingQuality = 'high'
    this.layer.destroyChildren()
    this.layer.scale({ x: k, y: k })
    this.layer.add(renderPerson(template, person, assets, ov).group)
    this.layer.draw()
    return new Promise((res) => this.layer.getNativeCanvasElement().toBlob(res, 'image/jpeg', 0.88))
  }

  destroy() { this.stage.destroy() }
}
