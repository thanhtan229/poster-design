/** [TINIX] Search the catalog's display name and existing tag fields. */
export function normalizeAssetQuery(value: unknown): string {
  return typeof value === 'string'
    ? value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim().replace(/\s+/g, ' ')
    : ''
}

export function matchesAsset(asset: { title?: unknown; name?: unknown; tag?: unknown; tags?: unknown }, query: string): boolean {
  const title = normalizeAssetQuery(asset.title) || normalizeAssetQuery(asset.name)
  const tags = [asset.tag, asset.tags].reduce<unknown[]>((values, field) => values.concat(field), [])
  return title.includes(query) || tags.some(tag => normalizeAssetQuery(tag).includes(query))
}

export type TextEditability = 'editable' | 'fixed' | 'partial' | 'unknown'

/** Use the same unwrapping as component insertion for old template exports. */
export function unwrapDesignData(data: string): string {
  const parsed = JSON.parse(data)
  return parsed && typeof parsed.data === 'string' ? parsed.data : data
}

/** Inspect both flat editor groups (parent UUIDs) and groups with nested children. */
export function componentTextEditability(data: string): TextEditability {
  try {
    const layers: any[] = [].concat(JSON.parse(unwrapDesignData(data)))
    let editable = false
    let fixed = false
    for (let i = 0; i < layers.length; i += 1) {
      const layer = layers[i]
      if (!layer || typeof layer !== 'object') continue
      if (layer.type === 'w-group' && Array.isArray(layer.children)) {
        layers.push(...layer.children)
      } else if (layer.type === 'w-text' && typeof layer.text === 'string') {
        editable = true
      } else if (layer.type === 'w-image' || layer.type === 'w-svg') {
        // The legacy fixed-label exporter assigned a semantic UUID to the raster
        // and its parent. Require both IDs and the actual parent relationship.
        const parent = typeof layer.parent === 'string' ? layer.parent : ''
        const legacyLabel = /^fixed-label-[a-f0-9]{20}$/.test(parent) &&
          layer.uuid === parent + '-image' && layers.some(group => group?.uuid === parent && group.type === 'w-group')
        if (layer.templateRole === 'text' || legacyLabel) fixed = true
      }
    }
    if (editable && fixed) return 'partial'
    if (editable) return 'editable'
    return fixed ? 'fixed' : 'unknown'
  } catch {
    return 'unknown'
  }
}
