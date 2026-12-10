<!--
 * @Author: ShawnPhang
 * @Date: 2021-08-27 15:16:07
 * @Description: 背景图
 * @LastEditors: ShawnPhang <https://m.palxp.cn>
 * @LastEditTime: 2024-08-12 09:49:35
-->
<template>
  <div class="wrap">
    <div class="color__box" :style="modelStyle.color">
      <div v-for="c in state.colors" :key="c" :style="{ background: c }" class="color__item" @click="setBGcolor(c)"></div>
    </div>
    <ul v-if="state.showList" v-infinite-scroll="loadData" class="infinite-list" :infinite-scroll-distance="150" style="overflow: auto">
      <div class="list" :style="modelStyle.list">
        <imageTip v-for="(item, i) in state.bgList" :key="i + 'i'" :detail="item">
          <div>
            <!-- [TINIX] Match the name shown for this asset in Chất liệu. -->
            <el-image class="list__img" :src="item.thumb || item.url" fit="cover" lazy loading="lazy" @click.stop="selectItem(item)" @dragstart="dragStart($event, item)"></el-image>
            <button v-if="assetDisplayName(item)" type="button" class="background-name" @click.stop="selectItem(item)">
              {{ assetDisplayName(item) }}
            </button>
          </div>
        </imageTip>
      </div>
      <div v-show="state.loading" class="loading"><i class="el-icon-loading"></i> {{ $t('common.loadingMore') }}</div>
      <div v-show="state.loadDone" class="loading">Đã tải hết</div>
    </ul>
  </div>
</template>

<script lang="ts" setup>
import { reactive, computed } from 'vue'
import api from '@/api'
import { assetDisplayName } from '@/utils/tinix/library-search' // [TINIX]

import { ElImage } from 'element-plus'
import { TGetImageListResult } from '@/api/material';
import { useCanvasStore, useWidgetStore } from '@/store';

type TCommonPanelData = {
  color: string
  list: string
}

type TTmpModalData = {
  widgetPanel: TCommonPanelData
  stylePanel: TCommonPanelData
}

type TProps = {
  model: 'widgetPanel'
}

type TState = {
  loading: boolean
  loadDone: boolean
  bgList: TGetImageListResult[]
  showList: boolean
  colors: string[]
}

const { model } = defineProps<TProps>()

const pageStore = useCanvasStore()
const widgetStore = useWidgetStore()

const state = reactive<TState>({
  loading: false,
  loadDone: false,
  bgList: [],
  showList: true,
  colors: ['#000000ff', '#999999ff', '#CCCCCCff', '#FFFFFFff', '#E65353ff', '#FFD835ff', '#70BC59ff', '#607AF4ff', '#976BEEff'],
})

// 临时用于改变样式
const models: TTmpModalData = {
  widgetPanel: {
    color: 'padding: 1.2rem 1rem',
    list: 'grid-template-columns: auto auto auto;padding: 0 1rem;',
  },
  stylePanel: {
    color: 'padding: 1.2rem 0;',
    list: 'grid-template-columns: repeat(3, 76px);',
  }
}

const modelStyle = computed(() => models[model])

const pageOptions = { page: 0, pageSize: 20 }
/** true = danh mục ảnh nền đang trống, dùng nguồn cũ */
let useLegacySource = false

const loadData = () => {
  if (state.loading) {
    return
  }
  load()
}

const load = async (init: boolean = false) => {
  if (state.loadDone) {
    return
  }
  state.loading = true
  pageOptions.page += 1

  if (init) {
    state.bgList = []
    pageOptions.page = 1
  }

  // [TINIX] Kho ảnh nền dùng chung với tab Chất liệu (danh mục "background"); nếu chưa có ảnh nào thì dùng danh sách cũ (thư viện Ảnh, danh mục 3)
  if (!useLegacySource) {
    const res: any = await api.material.getList({ cate: 'background', page: pageOptions.page, pageSize: pageOptions.pageSize } as any)
    const list = res?.list || []
    if (pageOptions.page === 1 && list.length === 0) {
      useLegacySource = true
    } else {
      state.bgList.push(...list)
      const total = Number(res?.total)
      if (list.length < pageOptions.pageSize || (Number.isFinite(total) && state.bgList.length >= total)) state.loadDone = true
    }
  }
  if (useLegacySource) {
    await api.material.getImagesList({ cate: 3, page: pageOptions.page }).then(({ list }) => {
      if (list.length > 0) {
        state.bgList.push(...list)
      } else {
        state.loadDone = true
      }
    })
  }

  setTimeout(() => {
    state.loading = false
  }, 100)
}

function setBGcolor(color: string) {
  pageStore.updatePageData({
    key: "backgroundImage",
    value: ''
  })
  pageStore.updatePageData({
    key: 'backgroundColor',
    value: color
  })
  widgetStore.selectWidget({
    uuid: '-1'
  })
  // store.dispatch('selectWidget', {
  //   uuid: '-1',
  // })
}

async function selectItem(item: TGetImageListResult) {
  // this.$store.commit('setShowMoveable', false) // 清理掉上一次的选择
  pageStore.updatePageData({
    key: 'backgroundTransform',
    value: {},
  })
  pageStore.updatePageData({
    key: 'backgroundImage',
    value: item.url
  })
  widgetStore.selectWidget({
    uuid: '-1'
  })
  // store.dispatch('selectWidget', {
  //   uuid: '-1',
  // })
}

function dragStart(_: MouseEvent, _item: TGetImageListResult) {
  widgetStore.setSelectItem({ data: {}, type: 'bg' })
  // store.commit('selectItem', { data: {}, type: 'bg' })
}


defineExpose({
  load,
  setBGcolor,
  loadData,
  modelStyle
})

</script>

<style lang="less" scoped>
.background-name {
  display: block;
  width: 100%;
  padding: 2px;
  border: 0;
  background: transparent;
  color: #242f3e;
  font-size: 11px;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.wrap {
  width: 100%;
  height: 100%;
}

.infinite-list {
  // margin-right: 0.4rem;
  height: 100%;
  padding-bottom: 150px;
  // scrollbar-width: none; /* Firefox */
  // -ms-overflow-style: none; /* IE 10+ */
}
// .infinite-list::-webkit-scrollbar {
//   display: none; /* Chrome Safari */
// }
.list {
  width: 100%;
  display: grid;
  grid-gap: 5px;
  &__img {
    cursor: pointer;
    width: 100%;
    height: 92px;
    border-radius: 4px;
  }
  &__img:hover::before {
    content: ' ';
    background: rgba(0, 0, 0, 0.1);
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    z-index: 1;
    pointer-events: none;
  }
}

.loading {
  padding-top: 1rem;
  text-align: center;
  font-size: 14px;
  color: #999;
}

.color {
  &__box {
    display: flex;
    flex-wrap: wrap;
  }
  &__item {
    border: 1px solid rgba(0, 0, 0, 0.08);
    margin: 2.8px;
    width: 43px;
    height: 36px;
    border-radius: 2px;
    cursor: pointer;
  }
}
</style>
