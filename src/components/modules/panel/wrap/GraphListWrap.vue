<!--
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Copyright (C) 2026 palxiao https://xpai.design
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * @Author: ShawnPhang <https://m.palxp.cn>
 * @Date: 2021-08-27 15:16:07
 * @Description: 素材列表
 * @LastEditors: Jeremy Yu <https://github.com/JeremyYu-cn>
 * @LastEditTime: 2024-09-25 00:39:00
-->
<template>
  <!-- [TINIX] Search the current scope, or the whole tab from the category overview. -->
  <div class="asset-library">
    <search-header v-model="keyword" type="none" show-clear :has-query="!!query" @submit="search" />
    <classHeader v-show="!showingResults" class="asset-library__overview" :types="categories" @select="selectCategory">
      <template v-slot="{ index }">
        <div class="asset-library__grid asset-library__grid--preview">
          <LibraryAssetCard v-for="item in previews[index]" :key="item.url" :name="assetDisplayName(item) || $t('tinix.ui.library.defaultMaterial')"
            :thumb="item.thumb || item.url" :mask="item.type === 'mask'"
            @start="dragStart($event, item)" @move="mousemove" @stop="mouseup" @select="selectItem(item)">
            <LibraryItemMenu kind="material" :item="item" @edit="openEdit" />
          </LibraryAssetCard>
        </div>
      </template>
    </classHeader>

    <div v-if="showingResults" :key="session" v-infinite-scroll="load" class="asset-library__results"
      :infinite-scroll-distance="150" :infinite-scroll-disabled="loading || done || failed">
      <button v-if="category" type="button" class="asset-library__back" @click="selectCategory(null)">
        <span aria-hidden="true">‹</span> {{ category.name }}
      </button>
      <div class="asset-library__grid">
        <LibraryAssetCard v-for="item in items" :key="item._libraryRef?.cate + item.url" :name="assetDisplayName(item) || $t('tinix.ui.library.defaultMaterial')"
          :thumb="item.thumb || item.url" :mask="item.type === 'mask'"
          @start="dragStart($event, item)" @move="mousemove" @stop="mouseup" @select="selectItem(item)">
          <LibraryItemMenu kind="material" :item="item" @edit="openEdit" />
        </LibraryAssetCard>
      </div>
      <LibraryResultsStatus :loading="loading" :failed="failed" :empty="done && items.length === 0"
        :can-clear="!!query" @retry="retry" @clear="search('')" />
    </div>
    <LibraryInfoDialog v-model="editState.visible" kind="material" :item="editState.item" />
  </div>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import LibraryAssetCard from '@/components/business/library/LibraryAssetCard.vue'
import LibraryResultsStatus from '@/components/business/library/LibraryResultsStatus.vue'
import LibraryItemMenu from '@/components/business/library/LibraryItemMenu.vue'
import LibraryInfoDialog from '@/components/business/library/LibraryInfoDialog.vue'
import { LIBRARY_CHANGED } from '@/utils/tinix/library-api'
import { assetDisplayName, prepareLibraryDrag, useLibrarySearch } from '@/utils/tinix/library-search'
import { isHandDrawnLibraryAsset } from '@/utils/tinix/hand-drawn-library' // [TINIX]
import '@/components/business/library/asset-library.less'
import api from '@/api'
import DragHelper from '@/common/hooks/dragHelper'
import { useControlStore, useCanvasStore, useWidgetStore } from '@/store'

import wImageSetting from '../../widgets/wImage/wImageSetting'
import { wSvgSetting } from '../../widgets/wSvg/wSvgSetting'
import setImageData from '@/common/methods/DesignFeatures/setImage'
import type { TGetListData } from '@/api/material'
import { storeToRefs } from 'pinia'

defineProps<{ active?: boolean }>()
const canvasStore = useCanvasStore()
const { dPage } = storeToRefs(canvasStore)
const categories = ref<{ cate: string; name: string }[]>([])
const previews = ref<TGetListData[][]>([])

function tagList(list: TGetListData[], cate?: number | string) {
  return list.map(item => ({
    ...item,
    _libraryRef: { kind: 'material' as const, cate: String(cate ?? item.libraryCategory), url: item.url },
  }))
}

const { category, keyword, query, items, loading, done, failed, showingResults, session, load, reset, search, selectCategory, retry } =
  useLibrarySearch<TGetListData>(async (options) => {
    const result = await api.material.getList({ ...options, scope: options.cate === undefined ? 'all' : undefined })
    return { ...result, list: tagList(result.list, options.cate) }
  })

async function loadTypes() {
  const result = await api.material.getAssetCategories('materials')
  const types = result.list || []
  const lists = await Promise.all(types.map(async ({ cate }) => {
    const { list } = await api.material.getList({ cate, page: 1, pageSize: 3 })
    return tagList(list, cate)
  }))
  previews.value = lists
  categories.value = types
}

const controlStore = useControlStore()
const widgetStore = useWidgetStore()
const dragHelper = new DragHelper()
let isDrag = false
let startPoint = { x: 99999, y: 99999 }

const editState = reactive<{ visible: boolean; item: TGetListData | null }>({ visible: false, item: null })
function openEdit(item: TGetListData) {
  editState.item = item
  editState.visible = true
}

function reloadLibrary(event: Event) {
  if ((event as CustomEvent).detail?.kind !== 'material') return
  void loadTypes()
  void reset()
}
onMounted(() => {
  void loadTypes()
  window.addEventListener(LIBRARY_CHANGED, reloadLibrary)
})
onBeforeUnmount(() => window.removeEventListener(LIBRARY_CHANGED, reloadLibrary))

const mouseup = (event: MouseEvent) => {
  event.preventDefault()
  setTimeout(() => {
    isDrag = false
    startPoint = { x: 99999, y: 99999 }
  }, 10)
}

const mousemove = (event: MouseEvent) => {
  event.preventDefault()
  if (!event.buttons) return
  if (Math.abs(event.x - startPoint.x) > 2 || Math.abs(event.y - startPoint.y) > 2) isDrag = true
}

async function selectItem(item: TGetListData) {
  if (isDrag) {
    return
  }
  // store.commit('setShowMoveable', false) // 清理掉上一次的选择
  controlStore.setShowMoveable(false) // 清理掉上一次的选择

  // [TINIX] Ảnh nền: bấm vào thì đặt làm nền trang (phủ kín, nằm dưới mọi lớp); muốn dùng như một lớp ảnh thì kéo thả vào canvas
  if (item.type === 'background') {
    canvasStore.updatePageData({ key: 'backgroundTransform', value: {} })
    canvasStore.updatePageData({ key: 'backgroundImage', value: item.url })
    widgetStore.selectWidget({ uuid: '-1' })
    return
  }
  const assetType = item.type === 'png' ? 'image' : item.type
  const libraryRef = item._libraryRef // [TINIX] nhớ mục gốc để lưu ngược về thư viện
  let setting = assetType === 'svg' ? JSON.parse(JSON.stringify(wSvgSetting)) : JSON.parse(JSON.stringify(wImageSetting))
  const img = await setImageData(item)

  setting.width = img.width
  setting.height = img.height // parseInt(100 / item.value.ratio, 10)
  const { width: pW, height: pH } = dPage.value
  setting.left = pW / 2 - img.width / 2
  setting.top = pH / 2 - img.height / 2
  setting.imgUrl = item.url
  if (assetType === 'svg') {
    setting.svgUrl = item.url
    const models = JSON.parse(item.model)
    for (const key in models) {
      if (Object.hasOwnProperty.call(models, key)) {
        setting[key] = models[key]
      }
    }
  }
  if (assetType === 'mask') {
    setting.mask = item.url
    setting.isContainer = true
  }
  if (libraryRef) setting.libraryRef = libraryRef // [TINIX]
  if (isHandDrawnLibraryAsset(item)) setting.materialCollection = 'hand-drawn' // [TINIX]
  const name = assetDisplayName(item)
  if (name) setting.layerName = name // [TINIX] Keep the library name in the layer panel.
  widgetStore.addWidget(setting)
  // store.dispatch('addWidget', setting)
}
async function dragStart(e: MouseEvent, item: TGetListData) {
  if (e.button !== 0) return
  isDrag = false
  startPoint = { x: e.x, y: e.y }
  const { width, height, thumb, url } = item
  const img = await prepareLibraryDrag(setImageData({ width, height, url: thumb || url }))
  if (!img) return
  dragHelper.start(e, img.canvasWidth)

  widgetStore.setSelectItem({ data: { value: item }, type: item.type === 'png' || item.type === 'background' ? 'image' : item.type })
  // store.commit('selectItem', { data: { value: item }, type: item.type })
}
</script>
