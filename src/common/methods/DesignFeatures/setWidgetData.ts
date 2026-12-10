/*
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Copyright (C) 2026 palxiao https://xpai.design
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */
/*
 * @Author: ShawnPhang
 * @Date: 2022-02-22 15:06:14
 * @Description: 设置元素时根据类型处理
 * @LastEditors: ShawnPhang <https://m.palxp.cn>
 * @LastEditTime: 2024-03-22 16:00:17
 */
// import store from '@/store'
// import { getImage } from '../getImgDetail'
import i18n from '@/languages'
import setImageData from '@/common/methods/DesignFeatures/setImage'
import { applyImageSource } from '@/utils/tinix/photo-source' // [TINIX]
import { assetDisplayName } from '@/utils/tinix/library-search' // [TINIX]
import { isHandDrawnLibraryAsset } from '@/utils/tinix/hand-drawn-library' // [TINIX]
// import wText from '@/components/modules/widgets/wText/wText.vue'
import { wTextSetting } from '@/components/modules/widgets/wText/wTextSetting'
// import wImage from '@/components/modules/widgets/wImage/wImage.vue'
import wImageSetting from '@/components/modules/widgets/wImage/wImageSetting'
import { wSvgSetting } from '@/components/modules/widgets/wSvg/wSvgSetting'

export default async function(type: string, item: TCommonItemData, data: Record<string, any>) {
  let setting = data
  if (type === 'text') {
    !item.fontFamily && !item.color ? (setting = JSON.parse(JSON.stringify(wTextSetting))) : (setting = item)
    !setting.text ? (setting.text = i18n.global.t('editor.panel.defaultText')) : (setting.text = decodeURIComponent(setting.text)) // item.text
    setting.fontSize = item.fontSize
    setting.width = item.width || item.fontSize * setting.text.length
    setting.fontWeight = item.fontWeight
  }
  if (type === 'image' || type === 'mask') {
    setting = JSON.parse(JSON.stringify(wImageSetting))
    const img = await setImageData(item.value)
    setting.width = img.width
    setting.height = img.height // parseInt(100 / item.value.ratio, 10)
    applyImageSource(setting, item.value) // [TINIX] imgUrl = bản nhẹ (nếu có), nhớ bản gốc (item.value.hq) cho lúc xuất
  }
  if (type === 'mask') {
    setting.mask = item.value.url
    setting.isContainer = true
  }
  if (type === 'svg') {
    setting = JSON.parse(JSON.stringify(wSvgSetting))
    const img = await setImageData(item.value)
    setting.width = img.width
    setting.height = img.height // parseInt(100 / item.value.ratio, 10)
    setting.svgUrl = item.value.url
    const models = JSON.parse(item.value.model)
    for (const key in models) {
      if (Object.hasOwnProperty.call(models, key)) {
        setting[key] = models[key]
      }
    }
  }
  // [TINIX] chất liệu kéo từ tab Chất liệu: nhớ mục gốc để lưu ngược về thư viện
  if (item?.value && (type === 'image' || type === 'svg' || type === 'mask')) {
    if (item.value._libraryRef) setting.libraryRef = item.value._libraryRef
    if (isHandDrawnLibraryAsset(item.value)) setting.materialCollection = 'hand-drawn'
    const name = assetDisplayName(item.value)
    if (name) setting.layerName = name
  }
  return setting
}
