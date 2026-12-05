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
 * @Date: 2022-01-27 11:05:48
 * @Description:  
 * @LastEditors: ShawnPhang <https://m.palxp.cn>
 * @Date: 2024-03-06 21:16:00
-->
<template>
  <!-- [TINIX] Enter and the search button submit the same form. -->
  <form class="search__wrap" role="search" @submit.prevent="submit">
    <el-dropdown v-if="type !== 'none'" placement="bottom-start">
      <div class="search__type"><i class="iconfont icon-ego-caidan" /></div>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for="type in state.materialCates" :key="type.id"
            @click="action('change', type, type.name)"
          >
            <span :class="['cate__text', { 'cate--select': state.currentIndex === type.name }]">{{ type.name }}</span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <span v-else style="width: 1rem"></span>

    <el-input v-model="state.searchValue" size="large" :aria-label="$t('editor.panel.searchPlaceholder')" :placeholder="$t('editor.panel.searchPlaceholder')" class="input-with-select" @keydown.enter="ignoreComposingEnter">
      <template #append>
        <el-button native-type="submit" :aria-label="$t('tinix.ui.library.search')" :title="$t('tinix.ui.library.search')">
          <el-icon class="search-icon" aria-hidden="true"><Search /></el-icon>
        </el-button>
      </template>
    </el-input>
    <button v-if="showClear && (state.searchValue || hasQuery)" type="button" class="search-clear" @click="clear">
      {{ $t('tinix.ui.library.clearSearch') }}
    </button>
  </form>
</template>
<script lang="ts" setup>
import i18n from '@/languages'
import { reactive, watch } from 'vue'
import { Search } from '@element-plus/icons-vue' // [TINIX]
import { ElIcon, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'
import api from '@/api'

type TProps = {
  type?: string
  modelValue?: string
  showClear?: boolean
  hasQuery?: boolean
}

type TEmits = {
  (event: 'update:modelValue', data: string): void
  (event: 'submit', data: string): void
  (event: 'change', data: TMaterialCatesData): void
}

type TMaterialCatesData = {id: string | number, name: string}

type TState = {
  searchValue: string
  materialCates: TMaterialCatesData[]
  currentIndex: string
}

const props = defineProps<TProps>()

const emit = defineEmits<TEmits>()

const state = reactive<TState>({
  searchValue: '',
  materialCates: [],
  currentIndex: '',
})

if (props.type != 'none') {
  state.materialCates = [{ id: 0, name: i18n.global.t('editor.panel.allTemplates') }]
  api.home.getTemplateCategories(0).then((res: any) => {
    const list = Array.isArray(res?.list) ? res.list : []
    state.materialCates = state.materialCates.concat(list)
  })
}

watch(
  () => state.searchValue,
  () => {
    emit('update:modelValue', state.searchValue)
  },
)

watch(() => props.modelValue, (value) => {
  if (value !== undefined) state.searchValue = value
}, { immediate: true })

function submit() {
  emit('submit', state.searchValue)
}

function ignoreComposingEnter(event: Event) {
  if (event instanceof KeyboardEvent && event.isComposing) event.preventDefault()
}

function clear() {
  state.searchValue = ''
  submit()
}

function action(fn: 'change', type: TMaterialCatesData, currentIndex: string) {
  currentIndex && (state.currentIndex = currentIndex)
  emit(fn, type)
}

defineExpose({
  action
})

</script>

<style lang="less" scoped>
:deep(.el-input__suffix) {
  padding-top: 9px;
}
.search__wrap {
  padding: 16px 1rem 0rem 0rem;
  display: flex;
  cursor: pointer;
}
.search-icon {
  color: #46566b;
  font-size: 16px;
}
.search-clear {
  flex: none;
  margin-left: 5px;
  padding: 0 4px;
  font-size: 12px;
  border: 0;
  background: transparent;
  color: #264eaa;
  cursor: pointer;
}
.search {
  &__type {
    border: 1px solid #e8eaec;
    color: #666666;
    width: 44px;
    margin: 0 0.6rem 0 1rem;
    border-radius: 4px;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    .iconfont {
      font-size: 20px;
    }
  }
  &__type:hover {
    color: @active-text-color;
  }
}

.cate {
  &__text {
    font-weight: 600;
  }
  &--select {
    color: @main-color;
  }
}
</style>
