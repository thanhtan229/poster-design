<!--
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Copyright (C) 2026 palxiao https://xpai.design
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * @Author: ShawnPhang
 * @Date: 2021-08-27 15:16:07
 * @Description: 素材列表，主要用于文字组合列表
 * @LastEditors: ShawnPhang <https://m.palxp.cn>
 * @LastEditTime: 2024-08-14 18:49:06
-->
<template>
  <!-- [TINIX] Search the current scope, or the whole tab from the category overview. -->
  <div class="asset-library">
    <search-header v-model="keyword" type="none" show-clear :has-query="!!query" @submit="search" />
    <classHeader v-show="!showingResults" class="asset-library__overview" :types="categories" @select="selectCategory">
      <template v-slot="{ index }">
        <div class="asset-library__grid asset-library__grid--preview">
          <LibraryAssetCard v-for="item in previews[index]" :key="item.id" :name="assetDisplayName(item) || $t('tinix.ui.library.defaultComp')"
            :thumb="item.cover" :text-editability="item.textEditability || 'unknown'"
            @start="dragStart($event, item)" @move="mousemove" @stop="mouseup" @select="selectItem(item)">
            <LibraryItemMenu kind="comp" :item="item" @edit="openEdit" />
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
        <LibraryAssetCard v-for="item in items" :key="item.id" :name="assetDisplayName(item) || $t('tinix.ui.library.defaultComp')"
          :thumb="item.cover" :text-editability="item.textEditability || 'unknown'"
          @start="dragStart($event, item)" @move="mousemove" @stop="mouseup" @select="selectItem(item)">
          <LibraryItemMenu kind="comp" :item="item" @edit="openEdit" />
        </LibraryAssetCard>
      </div>
      <LibraryResultsStatus :loading="loading" :failed="failed" :empty="done && items.length === 0"
        :can-clear="!!query" @retry="retry" @clear="search('')" />
    </div>
    <LibraryInfoDialog v-model="editState.visible" kind="comp" :item="editState.item" />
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
import '@/components/business/library/asset-library.less'
import api from '@/api'
import DragHelper from '@/common/hooks/dragHelper'
import { useControlStore, useCanvasStore, useWidgetStore } from '@/store'

import getComponentsData from '@/common/methods/DesignFeatures/setComponents'
import setItem2Data from '@/common/methods/DesignFeatures/setImage'
import type { TGetCompListResult, TTempDetail } from '@/api/home'

const canvasStore = useCanvasStore()
const categories = ref<{ cate: string; name: string }[]>([])
const previews = ref<TGetCompListResult[][]>([])
const compsCache = new Map<number, Promise<TTempDetail>>()

const { category, keyword, query, items, loading, done, failed, showingResults, session, load, reset, search, selectCategory, retry } =
  useLibrarySearch<TGetCompListResult>(options => api.home.getCompList({ ...options, type: 1 }))

async function loadTypes() {
  const result = await api.home.getTemplateCategories(1)
  const types = (result.list || []).filter(item => !item.hidden).map(item => ({ cate: item.name, name: item.name }))
  const lists = await Promise.all(types.map(async ({ cate }) => {
    const { list } = await api.home.getCompList({ type: 1, cate, page: 1, pageSize: 3 })
    return list
  }))
  previews.value = lists
  categories.value = types
}

const controlStore = useControlStore()
const widgetStore = useWidgetStore()
const dragHelper = new DragHelper()
let isDrag = false
let startPoint = { x: 99999, y: 99999 }

const editState = reactive<{ visible: boolean; item: TGetCompListResult | null }>({ visible: false, item: null })
function openEdit(item: TGetCompListResult) {
  editState.item = item
  editState.visible = true
}

function reloadLibrary(event: Event) {
  if ((event as CustomEvent).detail?.kind !== 'comp') return
  compsCache.clear()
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

const dragStart = async (e: MouseEvent, item: TGetCompListResult) => {
  if (e.button !== 0) return
  isDrag = false
  startPoint = { x: e.x, y: e.y }
  const { id, width, height, cover } = item
  const prepared = await prepareLibraryDrag(Promise.all([
    setItem2Data({ width, height, url: cover }),
    getCompDetail(id),
  ]))
  if (!prepared) return
  const [img, tempDetail] = prepared
  dragHelper.start(e, img.canvasWidth)
  const data = tagComp(JSON.parse(tempDetail.data), item)
  widgetStore.setSelectItem({ data, type: Array.isArray(data) ? 'group' : 'text' })
}

const selectItem = async (item: TGetCompListResult) => {
  if (isDrag) {
    return
  }
  // store.commit('setShowMoveable', false) // 清理掉上一次的选择
  controlStore.setShowMoveable(false) // 清理掉上一次的选择

  const tempDetail = await getCompDetail(item.id)
  const group: any = tagComp(await getComponentsData(tempDetail.data), item)
  let parent: Record<string, any> = { x: 0, y: 0 }
  const { width: pW, height: pH } = canvasStore.dPage

  Array.isArray(group) &&
    group.forEach((element) => {
      element.type === 'w-group' && (parent = element)
    })
  if (parent.isContainer) {
    group.forEach((element: any) => {
      element.left += (pW - parent.width) / 2
      element.top += (pH - parent.height) / 2
    })
    widgetStore.addGroup(group)
    // store.dispatch('addGroup', group)
  } else {
    group.text && (group.text = decodeURIComponent(group.text))
    group.left = pW / 2 - group.fontSize * (group.text.length / 2)
    group.top = pH / 2 - group.fontSize / 2
    widgetStore.addWidget(group)
    // store.dispatch('addWidget', group)
  }
}

/** [TINIX] Keep the catalog name and source reference on the inserted component. */
function tagComp(data: any, item: TGetCompListResult) {
  let root = data
  if (Array.isArray(data)) {
    const groups = data.filter(layer => layer?.type === 'w-group')
    root = groups.find(layer => String(layer.parent) === '-1') || groups[0]
  }
  if (root && typeof root === 'object') {
    root.libraryRef = { kind: 'comp', id: Number(item.id) }
    const name = assetDisplayName(item)
    if (name) root.layerName = name
  }
  return data
}

function getCompDetail(id: number): Promise<TTempDetail> {
  const cached = compsCache.get(id)
  if (cached) return cached
  const request = api.home.getTempDetail({ id, type: 1 }).catch(error => {
    if (compsCache.get(id) === request) compsCache.delete(id)
    throw error
  })
  compsCache.set(id, request)
  return request
}
</script>
