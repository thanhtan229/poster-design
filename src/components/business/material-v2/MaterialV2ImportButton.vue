<template>
  <el-button size="small" :disabled="busy" @click="picker?.click()">Nhập vật liệu v2</el-button>
  <input ref="picker" type="file" accept=".zip,application/zip" hidden @change="open" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElButton, ElMessage } from 'element-plus'

const picker = ref<HTMLInputElement>()
const busy = ref(false)

async function open(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || busy.value) return
  busy.value = true
  try {
    const { importMaterialV2 } = await import('@/utils/tinix/material-v2-editor')
    const { opened } = await importMaterialV2(file)
    if (opened) ElMessage.success('Đã nhập vật liệu TinixPoster v2')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : String(error))
  } finally {
    busy.value = false
  }
}
</script>
