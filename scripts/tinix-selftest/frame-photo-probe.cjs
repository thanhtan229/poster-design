// [TINIX] Find a screen coordinate by sampling rendered rim and mask alpha.
function findAlphaPoint(page, rim, type) {
  return page.evaluate(async ({ rim, type }) => {
    const canvas = document.querySelector('.design-canvas')
    const widgets = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('widgetStore').dWidgets
    const byId = new Map(widgets.map(layer => [layer.uuid, layer]))
    const paper = byId.get(rim)
    const photo = widgets.find(layer => layer.parent === paper.parent && layer.slot && layer.mask)
    const layerElement = uuid => canvas.querySelector('.layer[data-uuid="' + CSS.escape(uuid) + '"]')
    const image = layerElement(rim).querySelector('img.target')
    const mask = new Image()
    mask.src = photo.mask
    await mask.decode()

    const sampler = img => {
      const surface = document.createElement('canvas')
      surface.width = img.naturalWidth
      surface.height = img.naturalHeight
      const ctx = surface.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const alpha = ctx.getImageData(0, 0, surface.width, surface.height).data
      return (u, v) => u >= 0 && v >= 0 && u < 1 && v < 1
        ? alpha[(Math.floor(u * surface.width) + Math.floor(v * surface.height) * surface.width) * 4 + 3] : 0
    }
    const rimAlpha = sampler(image)
    const maskAlpha = sampler(mask)
    const rimElement = layerElement(rim)
    const canvasBounds = canvas.getBoundingClientRect()
    const scale = canvasBounds.width / canvas.offsetWidth
    // Derive the transform from the rendered DOM so the click probe stays independent of crop selection.
    const toScreen = element => {
      const bounds = element.getBoundingClientRect()
      const transform = getComputedStyle(element).transform
      const matrix = transform === 'none' ? new DOMMatrix() : new DOMMatrix(transform)
      const parent = getComputedStyle(element.parentElement).transform
      const group = parent === 'none' ? new DOMMatrix() : new DOMMatrix(parent)
      const rotation = group.multiply(matrix)
      return new DOMMatrix().translate(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
        .scale(scale).multiply(rotation).translate(-element.offsetWidth / 2, -element.offsetHeight / 2)
    }
    const paperToScreen = toScreen(rimElement)
    const screenToPaper = paperToScreen.inverse()
    const screenToPhoto = toScreen(layerElement(photo.uuid)).inverse()
    const sample = (alpha, point, layer) => alpha(
      layer.flip === 'Y' ? 1 - point.x / layer.width : point.x / layer.width,
      layer.flip === 'X' ? 1 - point.y / layer.height : point.y / layer.height,
    )
    let best
    for (let v = .014; v < .99; v += .016) {
      for (let u = .014; u < .99; u += .016) {
        const distance = (u - .5) ** 2 + (v - .5) ** 2
        if (best && distance >= best.distance) continue
        const position = paperToScreen.transformPoint({ x: u * paper.width, y: v * paper.height })
        const x = Math.round(position.x)
        const y = Math.round(position.y)
        // Sample the same rounded screen pixel sent to Chromium.
        const point = { x, y }
        const a = sample(rimAlpha, screenToPaper.transformPoint(point), paper)
        const m = sample(maskAlpha, screenToPhoto.transformPoint(point), photo)
        const matches = type === 'open' ? a === 0 && m === 255 : type === 'solid' ? a === 255 : a === 0 && m === 0
        if (!matches || document.elementFromPoint(x, y)?.closest('.layer[data-uuid]') !== rimElement) continue
        const stack = [...new Set(document.elementsFromPoint(x, y).map(el => el.closest('.design-canvas .layer[data-uuid]')?.dataset.uuid).filter(Boolean))]
        if (type === 'open' && !stack.includes(photo.uuid)) continue
        best = { x, y, a, m, stack, distance }
      }
    }
    return best
  }, { rim, type })
}

module.exports = { findAlphaPoint }
