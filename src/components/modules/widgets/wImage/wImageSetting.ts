import type { ImageEffects } from '@/utils/tinix/image-effects'
import i18n from '@/languages'
/*
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Copyright (C) 2026 palxiao https://xpai.design
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */
export type TImageSetting = {
  name: string
  type: string
  uuid: string
  width: number
  height: number
  left: number
  top: number
  zoom: number
  transform: string
  radius: number
  opacity: number
  parent: string
  imgUrl: string
  mask: string
  isContainer?: boolean
  setting: [],
  rotate: number
  record: {
    width: number
    height: number
    minWidth: number
    minHeight: number
    dir: string
  },
  lock: false,
  isNinePatch: false,
  flip: string | null
  sliceData: {
    ratio: number
    left: number
  }
  frameDragMode?: 'pan' | 'frame'
  effects?: Partial<ImageEffects>
  linkedPhotoId?: string
  cropEdit?: boolean
  origin?: { proxy: string; original: string } // [TINIX] ảnh gốc dùng khi xuất (imgUrl đang là bản nhẹ)
  slot?: boolean // [TINIX] khung ảnh của mẫu
  keepCover?: boolean // [TINIX] giữ ảnh phủ kín trang khi kéo
  fit?: string // [TINIX] 'cover' cho khung ảnh của Dựng theo mẫu: giữ kích thước khung, ảnh phủ kín (object-fit)
  cropX?: number
  cropY?: number
  imgRotate?: number // [TINIX] xoay ảnh bên trong khung (độ), xem utils/tinix/photo-frame.ts
  cutoutBorderUrl?: string
  stickerBorder?: import('@/utils/tinix/sticker-apply').StickerBorderMeta // [TINIX] PNG geometry and its unbordered source
  subjectBorder?: import('@/utils/tinix/sticker-style').StickerPreset // [TINIX] Reused when this SUBJECT is replaced
  subjectSample?: boolean // [TINIX] Prepared template artwork with no guaranteed clean cutout
  cutInset?: number // [TINIX] đường cắt laser lùi vào (px trang)
  printInset?: number // [TINIX] đệm trong suốt mỗi cạnh không tính vào hộp cắt (px trang)
  cutoutEdit?: { sourceUrl:string; cutoutUrl:string; mm:number;frame:{left:number;top:number;width:number;height:number} }
}

const setting: TImageSetting = {
  name: i18n.global.t('editor.widget.image'),
  type: 'w-image',
  uuid: '-1',
  width: 300,
  height: 300,
  left: 0,
  top: 0,
  zoom: 1,
  transform: '',
  radius: 0,
  opacity: 1,
  parent: '-1',
  imgUrl: '',
  mask: '',
  isContainer: false,
  setting: [],
  rotate: 0,
  record: {
    width: 0,
    height: 0,
    minWidth: 10,
    minHeight: 10,
    dir: 'all',
  },
  lock: false,
  isNinePatch: false,
  flip: '',
  sliceData: {
    ratio: 0,
    left: 0,
  }
}

export default setting
