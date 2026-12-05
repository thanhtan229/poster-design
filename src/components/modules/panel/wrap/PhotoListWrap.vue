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
 * @Date: 2022-02-11 18:48:23
 * @Description: 照片图库 Form:Unsplash无版权图片
 * @LastEditors: ShawnPhang <https://m.palxp.cn>
 * @LastEditTime: 2024-08-14 18:50:09
-->
<template>
  <!-- [TINIX] Search by name or tag in the open photo category. -->
  <div class="asset-library">
    <search-header v-model="keyword" type="none" show-clear :has-query="!!query" @submit="search" />
    <classHeader v-show="!showingResults" class="asset-library__overview" :types="categories" @select="selectCategory">
      <template v-slot="{ index }">
        <photo-list :isShort="true" :listData="previews[index]" show-names
          @drag="dragStart($event, previews[index])" @select="selectImg($event, previews[index])" />
      </template>
    </classHeader>
    <div v-if="showingResults" :key="session" class="asset-library__results photo-results">
      <button v-if="category" type="button" class="asset-library__back" @click="selectCategory(null)">
        <span aria-hidden="true">‹</span> {{ category.name }}
      </button>
      <LibraryResultsStatus :loading="loading && !items.length" :failed="failed" :empty="done && items.length === 0"
        :can-clear="!!query" @retry="retry" @clear="search('')" />
      <photo-list v-if="items.length" :isDone="done" :listData="items" show-names
        @load="load" @drag="dragStart($event, items)" @select="selectImg($event, items)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import api from '@/api'
import type { TGetImageListResult } from '@/api/material'
import wImageSetting from '../../widgets/wImage/wImageSetting'
import setImageData from '@/common/methods/DesignFeatures/setImage'
import { applyImageSource } from '@/utils/tinix/photo-source'
import { assetDisplayName, useLibrarySearch } from '@/utils/tinix/library-search'
import LibraryResultsStatus from '@/components/business/library/LibraryResultsStatus.vue'
import '@/components/business/library/asset-library.less'
import eventBus from '@/utils/plugins/eventBus'
import { useControlStore, useCanvasStore, useWidgetStore } from '@/store'

defineProps<{ active?: boolean }>()
const controlStore = useControlStore()
const widgetStore = useWidgetStore()
const { dPage } = storeToRefs(useCanvasStore())
const categories = ref<{ cate: string; name: string }[]>([])
const previews = ref<TGetImageListResult[][]>([])
const { category, keyword, query, items, loading, done, failed, showingResults, session, load, reset, search, selectCategory, retry } =
  useLibrarySearch<TGetImageListResult>(options =>
    api.material.getImagesList({ ...options, scope: options.cate === undefined ? 'all' : undefined }))

async function loadTypes() {
  const result = await api.material.getAssetCategories('photos')
  const types = result.list || []
  const lists = await Promise.all(types.map(async ({ cate }) => {
    const { list } = await api.material.getImagesList({ cate, page: 1, pageSize: 2 })
    return list
  }))
  previews.value = lists
  categories.value = types
}

function reloadLibrary() {
  void loadTypes()
  void reset()
}
onMounted(() => {
  void loadTypes()
  eventBus.on('tinix:photos-library-changed', reloadLibrary)
})
onBeforeUnmount(() => eventBus.off('tinix:photos-library-changed', reloadLibrary))

const selectImg = async (index: number, list: TGetImageListResult[]) => {
  const item = list[index]
  controlStore.setShowMoveable(false)
  const setting = JSON.parse(JSON.stringify(wImageSetting))
  const img = await setImageData(item)
  setting.width = img.width
  setting.height = img.height
  applyImageSource(setting, { url: item.url, hq: (item as any).hq })
  const name = assetDisplayName(item)
  if (name) setting.layerName = name
  const { width: pW, height: pH } = dPage.value
  setting.left = pW / 2 - img.width / 2
  setting.top = pH / 2 - img.height / 2
  widgetStore.addWidget(setting)
}

const dragStart = (index: number, list: TGetImageListResult[]) => {
  widgetStore.setSelectItem({ data: { value: list[index] }, type: 'image' })
}
</script>

<style scoped>
.photo-results {
  display: flex;
  flex-direction: column;
  padding: 0 12px;
}
.photo-results :deep(.img-list-wrap) {
  min-height: 0;
  flex: 1;
}
</style>
