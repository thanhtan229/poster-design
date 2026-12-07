type StickerAsset = {
  type?: string
  title?: string
  collection?: string
  _libraryRef?: { kind: string; cate: string }
}

export function isHandDrawnLibraryAsset(asset: StickerAsset) {
  if (asset._libraryRef?.kind !== 'material' || asset._libraryRef.cate !== 'png' ||
    (asset.type !== 'image' && asset.type !== 'png')) return false
  // Existing catalog entries carry the collection in their display title.
  return asset.collection !== undefined
    ? asset.collection === 'hand-drawn'
    : /^Hand-drawn\s*·\s*\S/i.test(asset.title ?? '')
}
